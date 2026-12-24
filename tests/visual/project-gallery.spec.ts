import { createHash } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

async function sandImage(page: Page) {
  const pixels = await page.locator('canvas').screenshot();
  return createHash('sha256').update(pixels).digest('hex');
}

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

async function expectOnTop(page: Page, name: string) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .elementFromPoint(innerWidth / 2, innerHeight / 2)
            ?.closest('a')
            ?.getAttribute('aria-label') ?? null,
      ),
    )
    .toBe(name);
}

async function showPanel(page: Page, slug: string, name: string) {
  await page
    .locator(`#work-${slug}`)
    .evaluate((mark) => mark.scrollIntoView({ behavior: 'instant' }));
  await expectOnTop(page, name);
}

test('Each panel opens its own page, and the way back lands on that panel', async ({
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
  for (const [name, slug] of [
    ['Explore Homelab', 'homelab'],
    ['Explore NTHU Confession', 'nthu-confession'],
    ['Explore Portfolio & Blog', 'portfolio'],
  ]) {
    const cover = page.getByRole('link', { name, exact: true });
    await showPanel(page, slug, name);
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
    await expect(page).toHaveURL(`/projects#work-${slug}`);
    await expectOnTop(page, name);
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
    await showPanel(page, 'nthu-confession', 'Explore NTHU Confession');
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
    await expect(
      page.locator('.projects-sand__letter').first(),
    ).toHaveAttribute('style', /translate/);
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
      (target) =>
        new Promise<number[]>((resolve) => {
          const positions: number[] = [];
          const started = performance.now();
          const sample = () => {
            positions.push(scrollY);
            const passed = performance.now() - started;
            const there = Math.abs(scrollY - target) <= 1;
            if (passed < 1000 || (!there && passed < 8000))
              requestAnimationFrame(sample);
            else resolve(positions);
          };
          requestAnimationFrame(sample);
        }),
      target,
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

test('Every project fills the screen, one key or one click away', async ({
  page,
}) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/projects');
    const link = (title: string) =>
      page.getByRole('link', { name: `Explore ${title}`, exact: true });
    await expect(link('NTHU Confession')).toHaveAccessibleDescription(
      'Anonymous stories from NTHU students. 2,340 followers',
    );
    await page.getByRole('link', { name: 'Explore the work' }).focus();
    const titles = ['Homelab', 'NTHU Confession', 'Portfolio & Blog'];
    for (const title of titles) {
      await page.keyboard.press('Tab');
      await expect(link(title)).toBeFocused();
      await expectOnTop(page, `Explore ${title}`);
      const box = (await link(title).boundingBox())!;
      const { width, height } = page.viewportSize()!;
      expect(box.width).toBe(width);
      expect(box.height).toBeGreaterThanOrEqual(height);
    }
    await page.keyboard.press('Shift+Tab');
    await expectOnTop(page, 'Explore NTHU Confession');
    for (const [from, to] of [
      ['NTHU Confession', 'Homelab'],
      ['Homelab', 'Portfolio & Blog'],
    ]) {
      await page
        .locator('.projects-panel', { has: link(from) })
        .locator('button', { hasText: to })
        .click();
      await expectOnTop(page, `Explore ${to}`);
    }
    await expect(link('Portfolio & Blog')).toHaveCSS('transform', 'none');
  }
});

test('Scrolling down moves the projects sideways, then carries on down', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  const turnLength = () =>
    page
      .locator('.projects-reel__mark')
      .nth(1)
      .evaluate((mark: HTMLElement) => mark.offsetTop);
  const at = async (turns: number, below = 0) => {
    const down = turns * (await turnLength()) + below;
    return page.evaluate(async (down) => {
      const reel = document.querySelector('.projects-reel')!;
      const start = reel.getBoundingClientRect().top + scrollY;
      scrollTo({ top: start + down, behavior: 'instant' });
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
      const round = (value: number) => Math.round(value * 100) / 100 + 0;
      return [...document.querySelectorAll('.projects-panel')].map((panel) => {
        const box = panel.getBoundingClientRect();
        const names = panel
          .querySelector('.projects-panel__index')!
          .getBoundingClientRect();
        return {
          across: round(box.left / innerWidth),
          down: round(box.top / innerHeight),
          names: round(names.left / innerWidth),
        };
      });
    }, down);
  };
  const across = (panels: { across: number }[]) => panels.map((p) => p.across);
  expect(across(await at(0))).toEqual([0, 1, 2]);
  const between = await at(0.5);
  expect(across(between)).toEqual([-0.5, 0.5, 1.5]);
  for (const { down, names } of between) {
    expect(down).toBe(0);
    expect(names).toBe(0);
  }
  expect(across(await at(1))).toEqual([-1, 0, 1]);
  expect(across(await at(2))).toEqual([-2, -1, 0]);
  const { width, height } = page.viewportSize()!;
  expect(await turnLength()).toBeGreaterThanOrEqual(
    Math.floor(Math.max(height * 1.5, width * 1.2)),
  );
  const after = await at(2, height / 2);
  expect(across(after)).toEqual([-2, -1, 0]);
  expect(after[2].down).toBe(-0.5);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(turnLength).toBe(height);
  const column = await at(1);
  expect(across(column)).toEqual([0, 0, 0]);
  expect(column.map(({ down }) => down)).toEqual([-1, 0, 1]);
});

const patient = expect.configure({ timeout: 20_000 });
const drawAnyway = async (page: Page, isMobile: boolean) => {
  await page.setViewportSize(
    isMobile ? { width: 320, height: 480 } : { width: 640, height: 400 },
  );
  await page.addInitScript(() => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 0.5 });
    const UNMASKED_RENDERER = 0x9246;
    const { getParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      return name === UNMASKED_RENDERER ? '' : getParameter.call(this, name);
    };
  });
};

test('The sun moves with the scroll, a drag or a key, and the leaves spell two letters', async ({
  page,
  isMobile,
}) => {
  test.slow();
  await drawAnyway(page, isMobile);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects/portfolio');
  const day = page.getByLabel('A day by the mangrove');
  const sun = page.getByRole('slider', { name: 'Move the sun' });
  const menu = page.getByRole('button', { name: 'Open navigation menu' });
  await expect(day).toHaveAttribute('data-ready', '', { timeout: 20_000 });
  await patient(sun).toHaveAttribute('aria-valuetext', 'Sunrise');

  const go = (time: number) =>
    day.evaluate((section: HTMLElement, time) => {
      const track = (section.offsetHeight - innerHeight) * 0.66;
      scrollTo({ top: track * time, behavior: 'instant' });
    }, time);
  for (const [time, value, heading] of [
    [0.26, /an X/, /^Day one/],
    [0.7, /an S/, /^I refine/],
  ] as const) {
    await go(time);
    await patient(sun).toHaveAttribute('aria-valuetext', value);
    await expect(page.getByRole('heading', { name: heading })).toHaveCSS(
      'opacity',
      '1',
    );
    await patient(menu).toHaveAttribute('data-tone', 'light');
  }
  await go(1);
  await patient(sun).toHaveAttribute('aria-valuetext', 'Night');
  await patient(menu).toHaveAttribute('data-tone', 'dark');
  await go(1 / 0.66);
  await patient(menu).toHaveAttribute('data-tone', 'light');

  await go(0);
  await patient(sun).toHaveAttribute('aria-valuenow', '0');
  const { width } = page.viewportSize()!;
  const box = (await sun.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.8 * 0.26, y, { steps: 4 });
  await page.mouse.up();
  await patient(sun).toHaveAttribute('aria-valuetext', /an X/);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);

  await sun.press('End');
  await patient(sun).toHaveAttribute('aria-valuetext', 'Night');
  await sun.press('Home');
  await patient(sun).toHaveAttribute('aria-valuetext', 'Sunrise');
});

test('The person strolls about on their own, and one can see through their eyes', async ({
  page,
  isMobile,
}) => {
  test.slow();
  await drawAnyway(page, isMobile);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects/portfolio');
  const day = page.getByLabel('A day by the mangrove');
  const person = page.getByRole('button', { name: /^See through/ });
  const place = () => person.evaluate((e) => e.style.translate);
  await patient(day).toHaveAttribute('data-ready', '');
  await patient(person).toBeVisible();
  const start = await place();
  await patient.poll(place).not.toBe(start);

  await person.focus();
  await patient
    .poll(async () => {
      const before = await place();
      await page.waitForTimeout(400);
      return (await place()) === before;
    })
    .toBe(true);
  await person.press('Enter');
  await patient(day).toHaveAttribute('data-person', /./);
  await expect(page.getByRole('button', { name: 'Go back' })).toBeFocused();
  for (const name of ['Walk', 'Push', 'Climb'])
    await expect(page.getByRole('button', { name })).toHaveCount(0);
  await page.getByRole('button', { name: 'Pause' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Go on' })).toBeVisible();

  await page.keyboard.press('Escape');
  await patient(day).toHaveAttribute('data-person', '');
  await patient(person).toBeVisible();
  await expect(page.getByRole('button', { name: 'Go back' })).toHaveCount(0);
});

test('Without motion the person waits until told to go on', async ({
  page,
  isMobile,
}) => {
  test.slow();
  await drawAnyway(page, isMobile);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/portfolio');
  const day = page.getByLabel('A day by the mangrove');
  const person = page.getByRole('button', { name: /^See through/ });
  await patient(day).toHaveAttribute('data-ready', '');
  await patient(person).toBeVisible();
  const start = await person.evaluate((e) => e.style.translate);
  await page.waitForTimeout(2500);
  expect(await person.evaluate((e) => e.style.translate)).toBe(start);

  await person.press('Enter');
  await patient(day).toHaveAttribute('data-person', /./);
  await page.getByRole('button', { name: 'Go on' }).press('Enter');
  await page.getByRole('button', { name: 'Go back' }).press('Enter');
  await patient(person).toBeVisible();
  await patient
    .poll(() => person.evaluate((e) => e.style.translate))
    .not.toBe(start);
});

test('Without motion only a hand moves the sun, and without WebGL the words stay', async ({
  page,
  isMobile,
}) => {
  test.slow();
  await drawAnyway(page, isMobile);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/portfolio');
  const day = page.getByLabel('A day by the mangrove');
  const sun = page.getByRole('slider', { name: 'Move the sun' });
  await expect(day).toHaveAttribute('data-ready', '', { timeout: 20_000 });
  await patient(sun).toHaveAttribute('aria-valuetext', /an X/);
  const title = (await page.locator('h1').boundingBox())!;
  const words = (await page
    .getByRole('heading', { name: /^Day one/ })
    .boundingBox())!;
  expect(words.y).toBeGreaterThan(title.y + title.height);
  await sun.focus();
  const top = await page.evaluate(() => scrollY);
  for (let i = 0; i < 5; i++) await sun.press('PageUp');
  await patient(sun).toHaveAttribute('aria-valuetext', /an S/);
  expect(await page.evaluate(() => scrollY)).toBe(top);

  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await expect(day).toHaveAttribute('data-plain', 'true');
  for (const name of [/^Day one/, /^I refine/])
    await expect(page.getByRole('heading', { name })).toHaveCSS('opacity', '1');
  await patient(sun).toHaveCount(0);
});

test('A case study shows on its first screen that more follows', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [slug, title] of [
    ['homelab', 'Homelab'],
    ['nthu-confession', 'NTHU Confession'],
  ]) {
    await page.goto(`/projects/${slug}`);
    const more = page.getByRole('link', { name: `More about ${title}` });
    await expect(more).toBeInViewport({ ratio: 1 });
    expect(
      await more
        .locator('svg')
        .evaluate(
          (arrow) =>
            arrow.getAnimations()[0].effect!.getComputedTiming().activeDuration,
        ),
    ).toBeLessThan(5000);
    if (!isMobile) {
      const { width } = page.viewportSize()!;
      await page.setViewportSize({ width, height: 740 });
      await expect(page.locator('.projects-work__case')).toBeInViewport();
    }
    await more.click();
    await expect
      .poll(() =>
        page
          .locator('#details')
          .evaluate((details) =>
            Math.abs(Math.round(details.getBoundingClientRect().top)),
          ),
      )
      .toBe(0);
  }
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
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect(tabs.locator('[aria-current]')).toHaveCount(1);
    for (const link of await tabs.getByRole('link').all())
      await link.click({ trial: true });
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
      page.getByRole('heading', { level: 1, name: title, exact: true }),
    ).toBeVisible();
    const tops = await page
      .locator('.projects-work__links > a')
      .evaluateAll((links: HTMLElement[]) =>
        links.map((link) => link.offsetTop),
      );
    expect(tops).toHaveLength(2);
    expect(tops[0]).toBe(tops[1]);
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
    const panels = await page.locator('.projects-panel').evaluateAll((all) =>
      all.map((panel) => {
        const { left, top } = panel.getBoundingClientRect();
        const box = (part: string) => {
          const element = panel.querySelector(`.projects-${part}`)!;
          const outer = element.getBoundingClientRect();
          const words = document.createRange();
          words.selectNodeContents(element);
          const inner = part === 'art' ? outer : words.getBoundingClientRect();
          return {
            left: inner.left - left,
            right: inner.right - left,
            top: outer.top - top,
            bottom: outer.bottom - top,
          };
        };
        return {
          title: box('panel__title'),
          copy: box('panel__copy'),
          action: box('panel__action'),
          index: box('panel__index'),
          art: box('art'),
        };
      }),
    );
    expect(panels).toHaveLength(3);
    for (const { title, copy, action, index } of panels) {
      expect(title.top).toBeGreaterThan(60);
      expect(title.right).toBeLessThanOrEqual(viewport.width);
      expect(copy.top).toBeGreaterThan(title.bottom);
      expect(copy.right).toBeLessThanOrEqual(viewport.width);
      expect(action.top).toBeGreaterThan(copy.bottom);
      expect(index.top).toBeGreaterThan(action.bottom);
      expect(index.bottom).toBeLessThanOrEqual(Math.max(480, viewport.height));
    }
    const [, { art, title }] = panels;
    expect(art.left > title.right || art.bottom < title.top).toBe(true);
    if (viewport.width <= 640) {
      const title = await page.getByRole('heading', { level: 1 }).boundingBox();
      await expect(
        page.locator('.projects-sand__letter').first(),
      ).toHaveAttribute('style', /translate/);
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
