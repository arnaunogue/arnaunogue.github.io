const lejana = document.querySelector(".lejana");
const media = document.querySelector(".media");
const sol = document.querySelector(".sol");

window.addEventListener("scroll", () => {
    const y = window.scrollY;
   lejana.style.transform = `translateY(${y * 0.15}px)`;
media.style.transform = `translateY(${y * 0.07}px)`;
sol.style.transform = `translateY(${y * 0.25}px)`;
});
const secciones = document.querySelectorAll("section");

const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
        if (entrada.isIntersecting) {
            entrada.target.classList.add("visible");
        }
    });
}, { threshold: 0.2 });

secciones.forEach((seccion) => observador.observe(seccion));
const vaca = document.querySelector(".vaca");

vaca.addEventListener("click", () => {
    vaca.classList.add("salta");
    setTimeout(() => {
        vaca.classList.remove("salta");
    }, 1000);
}); 