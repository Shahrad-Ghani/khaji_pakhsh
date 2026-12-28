import {pathSchema} from "../cms/contracts";

/** Next production route params can retain their percent-encoded segments.
 * Decode each segment exactly once, never introduce a new path separator.
 * The middleware also rejects encoded separators and double encoding.
 */
export function publicPathFromSegments(segments:readonly string[]):string|null {
 if(!segments.length)return null;
 try{
  const parts=segments.map(segment=>decodeURIComponent(segment));
  if(parts.some(part=>!part||/[\\/%]/u.test(part)))return null;
  const path="/"+parts.join("/");
  return pathSchema.safeParse(path).success?path:null;
 }catch{return null;}
}
