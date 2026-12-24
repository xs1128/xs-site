import {
  EVENING,
  LETTER_REST,
  MORNING,
  isBehindRoots,
  project,
  sunOnScreen,
  type Moment,
  type Scene,
} from './camera';
import { PERSON } from './measures';

export interface DayElements {
  section: HTMLElement;
  canvas: HTMLCanvasElement;
  sun: HTMLElement;
  person: HTMLElement;
}

const isResting = (time: number, rest: number) =>
  Math.abs(time - rest) <= LETTER_REST;

function describeTime(time: number) {
  if (isResting(time, MORNING)) return 'Morning. The leaves float into an X.';
  if (isResting(time, EVENING)) return 'Evening. The leaves float into an S.';
  if (time < MORNING) return 'Sunrise';
  if (time < EVENING) return 'Midday';
  return time < 0.94 ? 'Sunset' : 'Night';
}

function letterAt(time: number) {
  if (isResting(time, MORNING)) return 'x';
  return isResting(time, EVENING) ? 's' : '';
}

export function createOverlay({ section, sun, person }: DayElements) {
  const written = new Map<string, string | boolean>();
  const write = <T extends string | boolean>(
    key: string,
    value: T,
    apply: (value: T) => void,
  ) => {
    if (written.get(key) === value) return;
    written.set(key, value);
    apply(value);
  };
  const setData = (name: string, value: string) =>
    write(name, value, () => (section.dataset[name] = value));
  const setFlag = (element: HTMLElement, name: string, value: boolean) =>
    write(name, value, () => element.toggleAttribute(name, value));

  const placeSun = (
    { time, dive, inPerson }: Moment,
    screen: { width: number; height: number },
  ) => {
    const { x, y } = sunOnScreen(time, screen);
    write('sun', `${x}px ${y}px`, (at) => (sun.style.translate = at));
    setFlag(sun, 'inert', dive > 0.1 || inPerson > 0);
    write('now', String(Math.round(time * 100)), (now) =>
      sun.setAttribute('aria-valuenow', now),
    );
    write('text', describeTime(time), (text) =>
      sun.setAttribute('aria-valuetext', text),
    );
  };

  const placePerson = (
    scene: Scene,
    { who, dive, inPerson }: Moment,
    screen: { width: number; height: number },
  ) => {
    const spot = project(scene, [who.x, who.y, PERSON.height / 2], screen);
    setFlag(person, 'hidden', !spot || dive > 0.12 || inPerson > 0);
    setFlag(person, 'data-waits', who.speed === 0);
    if (!spot) return;
    setFlag(person, 'data-behind', isBehindRoots(scene, who));
    write('tall', `${Math.round(PERSON.height * spot.scale)}px`, (tall) =>
      person.style.setProperty('--tall', tall),
    );
    write('person at', `${spot.x}px ${spot.y}px`, (at) => {
      person.style.translate = at;
    });
  };

  return {
    update(
      scene: Scene,
      moment: Moment,
      screen: { width: number; height: number },
    ) {
      const { time, dive, inPerson } = moment;
      placeSun(moment, screen);
      placePerson(scene, moment, screen);
      const isDark = time > 0.82 && (dive < 0.8 || inPerson > 0.5);
      setData('tone', isDark ? 'dark' : 'light');
      setData('letter', letterAt(time));
      setData('person', inPerson > 0 ? 'near' : '');
      setFlag(section, 'data-moved', time > 0.05);
    },
  };
}
