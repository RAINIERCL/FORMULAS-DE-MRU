import katex from 'katex';
import 'katex/dist/katex.min.css';

/**
 * Renders an authentic LaTeX expression to HTML using KaTeX.
 * Bundles real Computer Modern math fonts locally via Vite so formulas look like
 * textbook LaTeX both during gameplay and in Classroom Projector Mode.
 *
 * @param {string} tex - Valid LaTeX math string
 * @param {boolean} [displayMode=false] - Use display-style centered math
 * @returns {string} Rendered KaTeX HTML markup
 */
export function renderLatex(tex, displayMode = false) {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'html',
    });
  } catch (_err) {
    return tex;
  }
}
