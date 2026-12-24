export type ThemePreference = "system" | "light" | "dark";

const THEME_KEY = "drift:theme";

export function rememberTheme(theme: ThemePreference): void {
  try {
    if (theme === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The choice then only lasts until the next reload
  }
}

/** Runs before the first paint, so that a chosen colour mode does not flash. */
export const APPLY_THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
