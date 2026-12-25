// The calculator: three subjects on one workbench. A page of lessons names its own one in data-mode.
import { start } from '../engine/workbench.js';
import { SUBJECTS } from '../subjects/index.js';

start(SUBJECTS, document.documentElement.dataset.mode);
