// A fixed pool of particles stays inside the footer. No per-frame JS or
// recurring timers are needed, even when the dashboard is left open.
const footer = document.createElement("footer");
footer.id = "signatureBanner";
footer.innerHTML = `
	<div class="sb7-ember-layer">
		<div id="motivationMessage"></div>
	</div>
	<div class="sb7-inner">
		🔥💀 This software was made by
		<strong class="sb7-name">Moditha Piyumal</strong>, also known as
		<strong class="sb7-name sb7-name-title">Elpitiya Sworn Translator</strong>, a Freelance Developer! 💀🔥
	</div>`;
const layer = footer.querySelector(".sb7-ember-layer");
for (let i = 0; i < 38; i++) {
	const particle = document.createElement("i");
	particle.setAttribute("aria-hidden", "true");
	const bright = i % 17 === 0;
	particle.className = bright ? "sb7-ember bright" : "sb7-ember";
	const size = bright ? 4 : 1 + Math.random() * 2;
	const duration = 2 + Math.random() * 4;
	particle.style.left = Math.random() * 100 + "%";
	particle.style.width = particle.style.height = size + "px";
	particle.style.setProperty("--duration", duration + "s");
	particle.style.setProperty("--delay", -Math.random() * duration + "s");
	particle.style.setProperty("--sway", Math.random() * 20 - 10 + "px");
	particle.style.setProperty("--drift", Math.random() * 40 - 20 + "px");
	layer.append(particle);
}
document.body.append(footer);
function syncMotion() {
	footer.classList.toggle("paused", document.hidden || !document.hasFocus());
}
document.addEventListener("visibilitychange", syncMotion);
window.addEventListener("focus", syncMotion);
window.addEventListener("blur", syncMotion);
syncMotion();
