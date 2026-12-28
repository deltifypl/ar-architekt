import { svg } from './drzwi.js';
document.querySelectorAll('[data-drzwi]').forEach((e) => e.insertAdjacentHTML('afterbegin', svg(e.dataset.drzwi, { line: 'linia' in e.dataset })));
