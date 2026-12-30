// The desktop packages bundle this entry into a single file beside network.js.
import {fetch} from "undici"
export const transport={fetch}
export { Agent, ProxyAgent } from 'undici'
