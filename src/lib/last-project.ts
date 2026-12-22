import { projects } from './projects';

// The project page seen last, so the gallery reopens on its picture. Written in
// the browser only: the server always renders the first project.
let slug = projects[0].slug;

export const getLastProject = () => slug;
export const setLastProject = (next: string) => {
  slug = next;
};
