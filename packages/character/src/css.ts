/**
 * Idle animations for the class hooks in renderCharacterSvg's output.
 * Inject once on any page that inlines the SVG. Without it the character is still.
 */
export const characterCss = `
.oshi-breath{animation:oshi-breath 3.4s ease-in-out infinite}
@keyframes oshi-breath{0%,100%{transform:translateY(0)}50%{transform:translateY(1.5px)}}
.oshi-blink{transform-box:fill-box;transform-origin:50% 0;transform:scaleY(0);animation:oshi-blink 4.2s linear infinite}
@keyframes oshi-blink{0%,93%{transform:scaleY(0)}96.5%{transform:scaleY(1)}100%{transform:scaleY(0)}}
.oshi-ahoge{transform-origin:122px 32px;animation:oshi-sway 3s ease-in-out infinite}
.oshi-ahoge--wobbly{animation-name:oshi-sway-wobbly;animation-duration:1.1s}
@keyframes oshi-sway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
@keyframes oshi-sway-wobbly{0%,100%{transform:rotate(-16deg)}50%{transform:rotate(16deg)}}
@media (prefers-reduced-motion:reduce){.oshi-chara *{animation:none!important}}
`.trim();
