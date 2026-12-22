import { createHash } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

async function sandImage(page: Page) {
  const pixels = await page.locator('canvas').screenshot();
  return createHash('sha256').update(pixels).digest('hex');
}

// Turned-over grains differ from before, so the sand is compared with itself.
async function expectStill(page: Page) {
  await expect
    .poll(
      async () => {
        const image = await sandImage(page);
        await page.waitForTimeout(300);
        return image === (await sandImage(page));
      },
      { timeout: 20000 },
    )
    .toBe(true);
}

test('The list opens each project on its own page, and the way back lands on the work', async ({
  page,
}) => {
  let statusRequests = 0;
  page.on('request', (request) => {
    if (request.url().includes('/api/homelab/status')) statusRequests++;
  });
  await page.goto('/projects');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: /^Projects\.$/,
    }),
  ).toBeVisible();
  const github = page.getByRole('link', {
    name: 'GitHub profile (opens in a new tab)',
  });
  await expect(github).toHaveAttribute('href', 'https://github.com/xs1128');
  await expect(github.locator('svg')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Open navigation menu' }),
  ).toBeVisible();
  await expect(page.locator('canvas')).toHaveAttribute('data-ready', 'true');
  expect(statusRequests).toBe(0);
  await page.screenshot({
    path: `/tmp/projects-gallery-${page.viewportSize()!.width}.png`,
  });
  const heading = page.getByRole('heading', { name: 'Selected work' });
  for (const [name, slug] of [
    ['Explore Homelab', 'homelab'],
    ['Explore NTHU Confession', 'nthu-confession'],
    ['Explore Portfolio & Blog', 'portfolio'],
  ]) {
    const cover = page.getByRole('link', { name, exact: true });
    await cover.scrollIntoViewIfNeeded();
    await expect(cover.locator('img')).toHaveJSProperty('complete', true);
    const from = await page.evaluate(() => scrollY);
    await cover.click();
    await expect(page).toHaveURL(`/projects/${slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(/\/projects$/);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(from, -1);
    await page.goForward();
    await expect(page).toHaveURL(`/projects/${slug}`);
    await page.getByRole('link', { name: 'All projects', exact: true }).click();
    await expect(page).toHaveURL('/projects#selected-work');
    await expect(heading).toBeInViewport();
    await page.goto('/projects');
  }
});

test('Only the chosen picture grows into its page, unless motion is reduced', async ({
  page,
}) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/projects');
    const cover = page.getByRole('link', { name: 'Explore NTHU Confession' });
    await cover.scrollIntoViewIfNeeded();
    await expect(cover.locator('img')).toHaveJSProperty('complete', true);
    await page.evaluate(() => {
      const moved = new Set<string>();
      Reflect.set(window, 'moved', moved);
      const sample = () => {
        for (const { effect } of document.getAnimations()) {
          const name = (effect as KeyframeEffect).pseudoElement?.match(
            /^::view-transition-group\((project-art-[a-z-]+)/,
          )?.[1];
          if (name && Number(effect!.getTiming().duration) > 0) moved.add(name);
        }
        requestAnimationFrame(sample);
      };
      sample();
    });
    await cover.click();
    await expect(page).toHaveURL('/projects/nthu-confession');
    await expect(page.locator('.projects-detail__hero')).toBeVisible();
    await page.waitForTimeout(700);
    expect(
      await page.evaluate(() => [...Reflect.get(window, 'moved')]),
    ).toEqual(
      reducedMotion === 'reduce' ? [] : ['project-art-nthu-confession'],
    );
  }
});

test('Hero text fits on laptop screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1365, height: 819 },
    { width: 1920, height: 600 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/projects');
    const title = await page.getByRole('heading', { level: 1 }).boundingBox();
    const copy = await page.locator('.projects-hero__copy').boundingBox();
    const mark = await page
      .locator('.projects-sand__letter')
      .first()
      .boundingBox();
    expect(title!.y + title!.height).toBeLessThan(copy!.y);
    expect(copy!.y + copy!.height).toBeLessThanOrEqual(viewport.height);
    expect(mark!.x).toBeGreaterThan(copy!.x + copy!.width);
  }
});

test('Explore scrolls smoothly to the gallery and respects reduced motion', async ({
  page,
  isMobile,
}) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/projects');
    const target = await page
      .locator('#selected-work')
      .evaluate((element) =>
        Math.round(
          element.getBoundingClientRect().top +
            scrollY -
            parseFloat(getComputedStyle(element).scrollMarginTop),
        ),
      );
    const samples = page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const positions: number[] = [];
          const started = performance.now();
          const sample = () => {
            positions.push(scrollY);
            if (performance.now() - started < 1000)
              requestAnimationFrame(sample);
            else resolve(positions);
          };
          requestAnimationFrame(sample);
        }),
    );
    const explore = page.getByRole('link', { name: 'Explore the work' });
    if (isMobile) await explore.tap();
    else await explore.click();
    const positions = await samples;
    const intermediate = positions.filter(
      (value) => value > 1 && value < target - 1,
    );
    expect(new Set(intermediate).size).toBeGreaterThanOrEqual(
      reducedMotion === 'reduce' ? 0 : 8,
    );
    if (reducedMotion === 'reduce') expect(intermediate).toHaveLength(0);
    await expect
      .poll(() => page.evaluate(() => scrollY))
      .toBeCloseTo(target, 0);
  }
});

test('The list shows the picture of the project in hand and stays flat', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  const link = (title: string) =>
    page.getByRole('link', { name: `Explore ${title}`, exact: true });
  const confession = link('NTHU Confession');
  await confession.scrollIntoViewIfNeeded();
  await expect(confession).toHaveAccessibleDescription(
    'Anonymous stories from NTHU students. 2,340 followers',
  );
  const shown = () =>
    page
      .locator('.projects-index .projects-art')
      .evaluateAll((all) =>
        all
          .filter((art) => getComputedStyle(art).opacity === '1')
          .map((art) => (art as HTMLElement).dataset.work),
      );
  if (isMobile) {
    // Every row carries its own picture.
    expect(await shown()).toHaveLength(3);
    await confession.tap();
    await expect(page).toHaveURL('/projects/nthu-confession');
    return;
  }
  await expect.poll(shown).toEqual(['homelab']);
  await confession.locator('.projects-index__title').hover();
  await expect.poll(shown).toEqual(['nthu-confession']);
  await expect(confession).toHaveCSS('transform', 'none');
  await link('Portfolio & Blog').focus();
  await expect.poll(shown).toEqual(['portfolio']);
  // The picture is part of its link, and the list reopens on it.
  await confession.focus();
  await expect.poll(shown).toEqual(['nthu-confession']);
  await confession.locator('.projects-art').click();
  await expect(page).toHaveURL('/projects/nthu-confession');
  await page.getByRole('link', { name: 'All projects', exact: true }).click();
  await expect(page).toHaveURL('/projects#selected-work');
  await expect.poll(shown).toEqual(['nthu-confession']);
});

test('Tabs stay pinned on project pages and switch between projects', async ({
  page,
}) => {
  await page.goto('/projects/homelab');
  const tabs = page.getByRole('navigation', { name: 'All projects' });
  const menu = page.getByRole('button', { name: 'Open navigation menu' });
  await expect(menu).toHaveAttribute('data-tone', 'dark');
  for (const [title, slug] of [
    ['NTHU Confession', 'nthu-confession'],
    ['Portfolio & Blog', 'portfolio'],
    ['Homelab', 'homelab'],
  ]) {
    await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' }));
    const tab = tabs.getByRole('link', { name: title, exact: true });
    await expect(tab).toBeInViewport({ ratio: 1 });
    await tab.click();
    await expect(page).toHaveURL(`/projects/${slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `${title}.`,
    );
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect(tabs.locator('[aria-current]')).toHaveCount(1);
    await expect(menu).toHaveAttribute(
      'data-tone',
      slug === 'portfolio' ? 'light' : 'dark',
    );
  }
});

test('Case studies explain the work, the showcase stays short, and all fit narrow screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [slug, title, next] of [
    ['homelab', 'Homelab', 'NTHU Confession'],
    ['nthu-confession', 'NTHU Confession', 'Portfolio & Blog'],
    ['portfolio', 'Portfolio & Blog', 'Homelab'],
  ]) {
    await page.goto(`/projects/${slug}`);
    await expect(
      page.getByRole('heading', { level: 1, name: `${title}.` }),
    ).toBeVisible();
    for (const name of ['Problem', 'What I did', 'Result'])
      await expect(
        page.getByRole('heading', { level: 2, name, exact: true }),
      ).toHaveCount(slug === 'portfolio' ? 0 : 1);
    await expect(
      page.getByRole('link', { name: `Next project: ${next}`, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Contact me', exact: true }),
    ).toHaveAttribute('href', '/#contact');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test('Gallery shares the full-page menu, traps focus, and locks scrolling', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  const trigger = page.getByRole('button', { name: 'Open navigation menu' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Site navigation' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveClass(/fullscreen-nav/);
  await expect(dialog.getByRole('link')).toHaveText([
    'GALLERY',
    'THE SUN',
    'SITE',
    'BLOG',
  ]);
  await expect(
    dialog.getByRole('link', { name: 'THE SUN', exact: true }),
  ).toHaveAttribute('href', '/projects#made-to-play');
  await expect(
    dialog.getByRole('link', { name: 'SITE', exact: true }),
  ).toHaveAttribute('href', '/');
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('link', { name: 'BLOG', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    dialog.getByRole('button', { name: 'Close navigation' }),
  ).toBeFocused();
  const before = await page.evaluate(() => scrollY);
  await page.mouse.move(100, 100);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  await expect(page.locator('html')).not.toHaveClass(/lenis-stopped/);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(200);

  await trigger.click();
  await dialog.getByRole('link', { name: 'SITE', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
});

test('Gallery stays readable and within the viewport on phones and tablets', async ({
  page,
}) => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 641, height: 720 },
    { width: 768, height: 1024 },
    { width: 1440, height: 1000 },
    { width: 1920, height: 720 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/projects');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(page.locator('canvas')).toHaveAttribute('data-ready', 'true');
    const resolution = await page
      .locator('canvas')
      .evaluate((canvas: HTMLCanvasElement) => ({
        actual: canvas.width,
        expected: Math.floor(
          canvas.getBoundingClientRect().width * devicePixelRatio,
        ),
      }));
    expect(resolution.actual).toBeGreaterThanOrEqual(resolution.expected);
    const rows = await page
      .locator('.projects-index__link')
      .evaluateAll((links) =>
        links.map((link) => {
          const box = (element: Element) => {
            const { left, right, top, bottom } =
              element.getBoundingClientRect();
            return { left, right, top, bottom };
          };
          return {
            row: box(link),
            title: box(link.querySelector('.projects-index__title')!),
            art: box(link.querySelector('.projects-art')!),
          };
        }),
      );
    expect(rows).toHaveLength(3);
    // All three fit in one view, except on the smallest phones.
    if (viewport.height > 600)
      expect(rows[2].row.bottom - rows[0].row.top).toBeLessThan(
        viewport.height,
      );
    for (const [index, { row, title, art }] of rows.entries()) {
      if (index) expect(row.top).toBeGreaterThan(rows[index - 1].row.top);
      if (viewport.width <= 640) expect(art.right).toBeLessThan(title.left);
      else expect(art.left).toBeGreaterThan(title.right);
    }
    if (viewport.width <= 640) {
      const title = await page.getByRole('heading', { level: 1 }).boundingBox();
      const mark = await page
        .locator('.projects-sand__letter')
        .first()
        .boundingBox();
      const copy = await page.locator('.projects-hero__copy').boundingBox();
      expect(mark!.y).toBeGreaterThan(title!.y + title!.height);
      expect(copy!.y).toBeGreaterThan(title!.y + title!.height);
    }
    await page.getByRole('link', { name: 'Explore the work' }).click();
    await expect(
      page.getByRole('heading', { name: 'Selected work', exact: true }),
    ).toBeInViewport();
  }
});

test('The sand rests until it is touched, then comes to rest again', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(canvas).toHaveCSS('opacity', '1');
  // A fingertip shows that the sand can be touched.
  const finger = page.locator('.projects-sand__finger');
  await expect(finger).toHaveAttribute('data-shown', 'true');
  await expect(finger).not.toHaveAttribute('data-shown', 'true');
  await expectStill(page);
  const rest = await sandImage(page);

  const middle = page.viewportSize()!.width * 0.6;
  if (isMobile) await page.touchscreen.tap(middle, 410);
  else {
    await page.mouse.move(middle, 200);
    await page.mouse.move(middle + 60, 420, { steps: 8 });
  }
  await expect.poll(() => sandImage(page)).not.toBe(rest);
  await expectStill(page);

  // Each letter can be pulled away on its own, and slides home.
  const [x, s] = await page.locator('.projects-sand__letter').all();
  const home = [(await x.boundingBox())!, (await s.boundingBox())!];
  const left = async (letter: typeof x) => (await letter.boundingBox())!.x;
  const [cx, cy] = [
    home[0].x + home[0].width / 2,
    home[0].y + home[0].height / 2,
  ];
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 60, cy - 30, { steps: 8 });
  await expect.poll(() => left(x)).toBeLessThan(home[0].x - 40);
  expect(await left(s)).toBeCloseTo(home[1].x, 0);
  // Pushed into the other one, it shoves it aside.
  await page.mouse.move(cx + 50, cy, { steps: 8 });
  await expect.poll(() => left(s)).toBeGreaterThan(home[1].x + 10);
  await page.mouse.up();
  await expect
    .poll(() => left(x), { timeout: 20000 })
    .toBeCloseTo(home[0].x, 0);
  await expect
    .poll(() => left(s), { timeout: 20000 })
    .toBeCloseTo(home[1].x, 0);
});

test('The fingertip comes back until the sand is pressed', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Same timer on both');
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  const finger = page.locator('.projects-sand__finger');
  for (let time = 0; time < 2; time++) {
    await expect(finger).toHaveAttribute('data-shown', 'true', {
      timeout: 13000,
    });
    await expect(finger).not.toHaveAttribute('data-shown', 'true');
  }
  await page.mouse.click(700, 300);
  await page.evaluate(() => {
    const finger = document.querySelector('.projects-sand__finger')!;
    new MutationObserver(() => Reflect.set(window, 'again', true)).observe(
      finger,
      { attributeFilter: ['data-shown'] },
    );
  });
  await page.waitForTimeout(11500);
  expect(await page.evaluate(() => Reflect.get(window, 'again'))).toBeFalsy();
});

test('Swiping over the sand still scrolls the page', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Touch only');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  await expect(page.locator('canvas')).toHaveAttribute('data-ready', 'true');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, y?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: y === undefined ? [] : [{ x: 120, y }],
    });
  await touch('touchStart', 420);
  for (let step = 1; step <= 10; step++) {
    await touch('touchMove', 420 - step * 16);
    await page.waitForTimeout(16);
  }
  await touch('touchEnd');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(20);
});

test('The sand stays still under reduced motion and survives a lost context', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(1500);
  await expect(page.locator('.projects-sand__finger')).toHaveCSS(
    'opacity',
    '0',
  );
  const rest = await sandImage(page);
  await page.mouse.move(200, 200);
  await page.mouse.move(300, 420, { steps: 8 });
  await page.waitForTimeout(300);
  expect(await sandImage(page)).toBe(rest);

  await canvas.evaluate((element: HTMLCanvasElement) => {
    const extension = element
      .getContext('webgl')
      ?.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('Context loss extension unavailable');
    Reflect.set(window, 'restoreSand', () => extension.restoreContext());
    extension.loseContext();
  });
  await expect(canvas).not.toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => Reflect.get(window, 'restoreSand')());
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect.poll(() => sandImage(page)).toBe(rest);
});

test('Very narrow screens never scroll sideways', async ({ page }) => {
  for (const width of [150, 229]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/projects');
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      )
      .toBe(0);
  }
});
