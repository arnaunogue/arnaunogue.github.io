
const secciones = document.querySelectorAll("section, .final");

const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
        if (entrada.isIntersecting) {
            entrada.target.classList.add("visible");
        }
    });
}, { threshold: 0.2 });

secciones.forEach((seccion) => observador.observe(seccion));

