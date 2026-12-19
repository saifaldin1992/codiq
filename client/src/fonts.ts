/**
 * Decision ق-326 — the platform's fonts are served from this origin, three weights each (400,
 * 600, 700), instead of five from Google. Rubik carries Arabic and Inter Latin (index.css,
 * --font-sans); each file below declares one weight of one script with its unicode-range, so a
 * page downloads only the faces its text uses. 300 and 500 are gone: the browser draws them
 * with the nearest weight there is.
 */
import "@fontsource/rubik/arabic-400.css";
import "@fontsource/rubik/arabic-600.css";
import "@fontsource/rubik/arabic-700.css";
import "@fontsource/rubik/latin-400.css";
import "@fontsource/rubik/latin-600.css";
import "@fontsource/rubik/latin-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
