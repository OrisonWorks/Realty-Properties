/**
 * Light / dark theme. The choice lives in a "theme" cookie so the server can render
 * <html class="dark"> itself (no flash, and it survives any client re-render).
 */
export const THEME_COOKIE = "theme";
export type Theme = "light" | "dark";

/** First visit (no cookie yet): follow the device setting and remember it. */
export const THEME_SCRIPT = `try{if(!/(?:^|; )theme=/.test(document.cookie)){var d=matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark");document.cookie="theme="+(d?"dark":"light")+";path=/;max-age=31536000;samesite=lax"}}catch(e){}`;
