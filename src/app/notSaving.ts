/** One line for Learn and the Flight log when the browser refuses to store progress (AppStore.saving is false). */
import { h } from '../ui/dom';

export const notSavingNote = (): HTMLElement => h('p', { class: 'not-saving', role: 'status' },
  'This browser is not saving your progress. Finished lessons are kept until you close this tab. Allow site data for this page, or leave the private window.');
