const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
canvas.width = document.getElementById("contenido").clientWidth;
canvas.height = document.getElementById("contenido").clientHeight;

let estados = [];
let transiciones = [];
let seleccionado = null;
let modo = null;
let estadoCount = 0;

// ---- Etiquetas automáticas para transiciones ----
let contadorTransiciones = 0;
function generarEtiqueta() {
    const letras = "abcdefghijklmnopqrstuvwxyz";
    let n = contadorTransiciones;
    let etiqueta = "";
    do {
        etiqueta = letras[n % 26] + etiqueta;
        n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    contadorTransiciones++;
    return etiqueta;
}

// Historial para deshacer/rehacer
let historial = [];
let rehacerHistorial = [];

function guardarHistorial() {
    historial.push({
        estados: JSON.parse(JSON.stringify(estados)),
        transiciones: JSON.parse(JSON.stringify(transiciones))
    });
    rehacerHistorial = []; // limpiar rehacer
}

class Estado {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radio = 30;
        this.nombre = "q" + estadoCount++;
        this.inicial = false;
        this.final = false;
    }

    dibujar() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radio, 0, 2 * Math.PI);
        ctx.fillStyle = "white";
        ctx.fill();
        ctx.strokeStyle = "#1d3557";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.closePath();

        if (this.final) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radio - 5, 0, 2 * Math.PI);
            ctx.stroke();
            ctx.closePath();
        }

        if (this.inicial) {
            ctx.beginPath();
            ctx.moveTo(this.x - this.radio - 20, this.y);
            ctx.lineTo(this.x - this.radio, this.y - 10);
            ctx.lineTo(this.x - this.radio, this.y + 10);
            ctx.fillStyle = "#1d3557";
            ctx.fill();
            ctx.closePath();
        }

        ctx.fillStyle = "#1d3557";
        ctx.font = "16px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.nombre, this.x, this.y);
    }

    contiene(x, y) {
        return Math.hypot(this.x - x, this.y - y) <= this.radio;
    }
}

class Transicion {
    constructor(origen, destino, simbolo = "a") {
        this.origen = origen;
        this.destino = destino;
        this.simbolo = simbolo;
    }

    dibujar() {
        // --- Auto-bucle (estrella de Kleene) ---
        if (this.origen === this.destino) {
            const rEstado = this.origen.radio;
            const cx = this.origen.x;
            const cy = this.origen.y - rEstado - 16; // centro del loop sobre el estado
            const rLoop = 18;

            // Loop
            ctx.beginPath();
            ctx.arc(cx, cy, rLoop, 0, 2 * Math.PI);
            ctx.strokeStyle = "black";
            ctx.stroke();
            ctx.closePath();

            // Flecha tangente (a la derecha del loop, apuntando hacia abajo)
            const ax = cx + rLoop;
            const ay = cy;
            const headlen = 9;
            const angle = Math.PI / 2; // tangente hacia abajo
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(
                ax - headlen * Math.cos(angle - Math.PI / 6),
                ay - headlen * Math.sin(angle - Math.PI / 6)
            );
            ctx.moveTo(ax, ay);
            ctx.lineTo(
                ax - headlen * Math.cos(angle + Math.PI / 6),
                ay - headlen * Math.sin(angle + Math.PI / 6)
            );
            ctx.stroke();
            ctx.closePath();

            // Etiqueta
            ctx.fillStyle = "black";
            ctx.font = "14px Arial";
            ctx.textAlign = "center";
            ctx.fillText(this.simbolo, cx, cy - rLoop - 6);
            return;
        }

        // --- Transición normal ---
        const dx = this.destino.x - this.origen.x;
        const dy = this.destino.y - this.origen.y;
        const ang = Math.atan2(dy, dx);
        const startX = this.origen.x + Math.cos(ang) * this.origen.radio;
        const startY = this.origen.y + Math.sin(ang) * this.origen.radio;
        const endX = this.destino.x - Math.cos(ang) * this.destino.radio;
        const endY = this.destino.y - Math.sin(ang) * this.destino.radio;

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.strokeStyle = "black";
        ctx.stroke();

        // Flecha
        const headlen = 10;
        const angle = Math.atan2(endY - startY, endX - startX);
        ctx.lineTo(
            endX - headlen * Math.cos(angle - Math.PI / 6),
            endY - headlen * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(endX, endY);
        ctx.lineTo(
            endX - headlen * Math.cos(angle + Math.PI / 6),
            endY - headlen * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
        ctx.closePath();

        // Texto (símbolo)
        let mx = (startX + endX) / 2;
        let my = (startY + endY) / 2;
        ctx.fillStyle = "black";
        ctx.font = "14px Arial";
        ctx.textAlign = "center";
        ctx.fillText(this.simbolo, mx, my - 10);
    }

    contiene(x, y) {
        // Detección para auto-loop
        if (this.origen === this.destino) {
            const rEstado = this.origen.radio;
            const cx = this.origen.x;
            const cy = this.origen.y - rEstado - 16;
            const rLoop = 18;
            const dist = Math.abs(Math.hypot(x - cx, y - cy) - rLoop);
            return dist < 8; // clic cerca del loop
        }
        // Detección aproximada para transiciones normales (cerca del punto medio)
        let mx = (this.origen.x + this.destino.x) / 2;
        let my = (this.origen.y + this.destino.y) / 2;
        return Math.hypot(mx - x, my - y) < 20;
    }
}

function dibujarTodo() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    transiciones.forEach(t => t.dibujar());
    estados.forEach(e => e.dibujar());
}

let arrastrando = false;

canvas.addEventListener("mousedown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (modo === "agregar") {
        estados.push(new Estado(x, y));
        guardarHistorial();
        dibujarTodo();
    } else if (modo === "seleccionar") {
        for (let est of estados) {
            if (est.contiene(x, y)) {
                seleccionado = est;
                arrastrando = true;
                break;
            }
        }
        if (!seleccionado) {
            for (let t of transiciones) {
                if (t.contiene(x, y)) {
                    seleccionado = t;
                    break;
                }
            }
        }
    }
});

canvas.addEventListener("mousemove", (e) => {
    if (arrastrando && seleccionado instanceof Estado) {
        const rect = canvas.getBoundingClientRect();
        seleccionado.x = e.clientX - rect.left;
        seleccionado.y = e.clientY - rect.top;
        dibujarTodo();
    }
});

canvas.addEventListener("mouseup", () => {
    if (arrastrando) {
        guardarHistorial();
    }
    arrastrando = false;
});

canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Crear transición: ahora permite origen==destino (estrella de Kleene)
    if (modo === "transicion" && seleccionado instanceof Estado) {
        for (let est of estados) {
            if (est.contiene(x, y)) {
                const etiqueta = generarEtiqueta(); // <- automática
                transiciones.push(new Transicion(seleccionado, est, etiqueta));
                guardarHistorial();
                seleccionado = null;
                dibujarTodo();
                break;
            }
        }
    }
});

// Atajos de teclado
document.addEventListener("keydown", (e) => {
    if (e.key === "a" || e.key === "A") modo = "agregar";
    if (e.key === "s" || e.key === "S") modo = "seleccionar";
    if (e.key === "t" || e.key === "T") modo = "transicion";

    if ((e.key === "i" || e.key === "I") && seleccionado instanceof Estado) {
        seleccionado.inicial = true;
        guardarHistorial();
        dibujarTodo();
    }
    if ((e.key === "f" || e.key === "F") && seleccionado instanceof Estado) {
        seleccionado.final = true;
        guardarHistorial();
        dibujarTodo();
    }
    if ((e.key === "r" || e.key === "R") && seleccionado) {
        let nuevoNombre = prompt("Nuevo nombre:", seleccionado.nombre || seleccionado.simbolo);
        if (nuevoNombre) {
            if (seleccionado instanceof Estado) seleccionado.nombre = nuevoNombre;
            if (seleccionado instanceof Transicion) seleccionado.simbolo = nuevoNombre;
            guardarHistorial();
            dibujarTodo();
        }
    }
    if ((e.key === "c" || e.key === "C") && seleccionado instanceof Transicion) {
        let nuevoSimbolo = prompt("Nuevo símbolo de transición:", seleccionado.simbolo);
        if (nuevoSimbolo) {
            seleccionado.simbolo = nuevoSimbolo;
            guardarHistorial();
            dibujarTodo();
        }
    }
    if (e.key === "Delete" && seleccionado) {
        if (seleccionado instanceof Estado) {
            estados = estados.filter(est => est !== seleccionado);
            transiciones = transiciones.filter(t => t.origen !== seleccionado && t.destino !== seleccionado);
        } else if (seleccionado instanceof Transicion) {
            transiciones = transiciones.filter(t => t !== seleccionado);
        }
        seleccionado = null;
        guardarHistorial();
        dibujarTodo();
    }

    // Deshacer (Ctrl+Z)
    if (e.ctrlKey && e.key.toLowerCase() === "z") {
        if (historial.length > 0) {
            rehacerHistorial.push({
                estados: JSON.parse(JSON.stringify(estados)),
                transiciones: JSON.parse(JSON.stringify(transiciones))
            });
            const prev = historial.pop();
            estados = prev.estados.map(eo => Object.assign(new Estado(), eo));
            transiciones = prev.transiciones.map(t => new Transicion(
                estados.find(eo => eo.nombre === t.origen.nombre),
                estados.find(eo => eo.nombre === t.destino.nombre),
                t.simbolo
            ));
            dibujarTodo();
        }
    }

    // Rehacer (Ctrl+Y)
    if (e.ctrlKey && e.key.toLowerCase() === "y") {
        if (rehacerHistorial.length > 0) {
            historial.push({
                estados: JSON.parse(JSON.stringify(estados)),
                transiciones: JSON.parse(JSON.stringify(transiciones))
            });
            const next = rehacerHistorial.pop();
            estados = next.estados.map(eo => Object.assign(new Estado(), eo));
            transiciones = next.transiciones.map(t => new Transicion(
                estados.find(eo => eo.nombre === t.origen.nombre),
                estados.find(eo => eo.nombre === t.destino.nombre),
                t.simbolo
            ));
            dibujarTodo();
        }
    }

    // Exportar PNG
    if (e.key === "e" || e.key === "E") {
        const link = document.createElement("a");
        link.download = "diagrama.png";
        link.href = canvas.toDataURL("image/png");
        link.click();
    }

    // Limpiar todo
    if (e.key === "l" || e.key === "L") {
        if (confirm("¿Seguro que deseas borrar todo?")) {
            estados = [];
            transiciones = [];
            seleccionado = null;
            contadorTransiciones = 0; // reiniciar etiquetas automáticas
            guardarHistorial();
            dibujarTodo();
        }
    }
});
