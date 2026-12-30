import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
/** The real manuscripts live in a private repository, because prompts and ending conditions spoil the stories.
 * `seed/works` holds what the site already shows plus stand-in private settings, enough to run the app and its checks.
 * IRUKA_STORIES names a checkout of the private repository and switches everything to the real ones. */
const folder=process.env.IRUKA_STORIES?.trim();
export const hasStories=!!folder;
export const storiesFolder=folder?resolve(folder):null;
export const storiesRoot=folder?pathToFileURL(`${resolve(folder)}/works/`):new URL('../../seed/works/',import.meta.url);
/** For commands that write to the live database: a stand-in published there would replace a story readers are in. */
export function requireStories():string{
 if(!storiesFolder)throw new Error('IRUKA_STORIES must name a checkout of the private manuscripts; seed/works holds stand-ins only.');
 return storiesFolder;
}
