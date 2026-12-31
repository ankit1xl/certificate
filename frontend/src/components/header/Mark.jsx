// featureos:global-header@1.0.0
import { splitMatch } from './logic';

/** Text with the first match highlighted. */
export default function Mark({ text, query }) {
  const parts = splitMatch(text, query);
  return parts ? <>{parts[0]}<mark>{parts[1]}</mark>{parts[2]}</> : text;
}
