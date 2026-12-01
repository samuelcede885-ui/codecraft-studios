import { HERO_SPEED, heroStages } from "@/data/heroStages";

declare global {
  interface Window {
    /** El script en línea ya arrancó el video del hero (antes de que cargue React). */
    __faryHeroStarted?: boolean;
    /** HeroExperience ya tomó el control de la sincronía. */
    __faryHeroReact?: boolean;
  }
}

/**
 * Script en línea dentro del HTML del hero. Solo actúa cuando el hero es lo primero en pantalla
 * (sin intro 3D: menos movimiento no, porque ahí el video empieza en pausa; ahorro de datos o poca
 * memoria sí): arranca el video sin esperar al JavaScript de la página y, hasta que HeroExperience
 * toma el relevo, mantiene el pie de foto sincronizado leyendo `currentTime` (nunca temporizadores).
 * Si el navegador bloquea el arranque, lo reintenta en el primer toque o tecla.
 */
export function heroStarterScript() {
  const stages = JSON.stringify(heroStages.map((s) => [s.start, s.end]));
  return `(function(){
var d=document,v=d.querySelector(".hero-video"),hero=d.getElementById("inicio");
if(v&&(d.documentElement.classList.contains("no-intro3d")||!d.querySelector(".intro3d")))v.poster=v.dataset.poster;
if(!v||!hero||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
if(!d.documentElement.classList.contains("no-intro3d")&&d.querySelector(".intro3d"))return;
var S=${stages},sp=${HERO_SPEED},items=d.querySelectorAll(".hero-caption__item");
function st(i,k){return i===k?"active":i<k?"past":"next"}
function at(t){for(var i=0;i<S.length;i++)if(t>=S[i][0]&&t<S[i][1])return i;return S.length-1}
function sync(){if(window.__faryHeroReact)return;var k=at(v.currentTime);for(var i=0;i<items.length;i++)items[i].setAttribute("data-state",st(i,k));requestAnimationFrame(sync)}
var E=["touchstart","pointerdown","keydown"];function retry(){E.forEach(function(e){removeEventListener(e,retry)});if(v.paused&&!v.dataset.userPaused){var q=v.play();if(q&&q.catch)q.catch(function(){})}}
window.__faryHeroStarted=true;v.preload="auto";v.defaultPlaybackRate=sp;v.playbackRate=sp;var p=v.play();if(p&&p.catch)p.catch(function(){E.forEach(function(e){addEventListener(e,retry,{passive:true,once:true})})});sync()})();`;
}
