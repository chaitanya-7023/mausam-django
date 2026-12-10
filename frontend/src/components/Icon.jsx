import { icon } from '../lib/icons.jsx';

export function Icon({ name, className = '' }) {
  return <span className="icon-wrap" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon(name, className) }} />;
}

export function SvgMarkup({ html, className = '' }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
