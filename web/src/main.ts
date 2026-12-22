import { cargarDatos, type DatosWeb } from './datos.ts';
import { ejecutar } from './motor/ejecutar.ts';
import type { Obligatorio, Sugerencia } from './motor/tipos.ts';
import { $, h } from './ui/dom.ts';
import { fecha } from './ui/formato.ts';
import { montarFormulario } from './ui/formulario.ts';
import { pintarResultados } from './ui/resultados.ts';

const FALTA: Record<Obligatorio, { texto: string; foco: string }> = {
  celda: { texto: 'Indica desde dónde sales', foco: '#direccion' },
  modo: { texto: 'Elige cómo te mueves', foco: 'input[name=modo]' },
  edad: { texto: 'Escribe tu edad', foco: '#edad' },
  tarifa: { texto: 'Elige la tarifa que pagas', foco: '#tarifa' },
  disponibilidad: { texto: 'Marca al menos un día, con hora de inicio anterior a la de término', foco: '#dia-lunes' },
};

function iniciar(datos: DatosWeb) {
  const formulario = $<HTMLFormElement>('#formulario');
  const errores = $('#errores');
  const zona = $('#resultados');
  const boton = $<HTMLButtonElement>('#calcular');
  const lector = montarFormulario(datos);

  function mostrarFaltantes(faltantes: Obligatorio[]) {
    for (const el of formulario.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
    errores.hidden = faltantes.length === 0;
    if (!faltantes.length) return;
    // Se listan en el orden en que aparecen en el formulario.
    const orden = (Object.keys(FALTA) as Obligatorio[]).filter((f) => faltantes.includes(f));
    errores.replaceChildren(
      h('p', {}, 'Falta completar:'),
      h('ul', {}, ...orden.map((f) => h('li', {}, h('button', {
        type: 'button', class: 'enlace', click: () => $(FALTA[f].foco).focus(),
      }, FALTA[f].texto)))));
    orden.forEach((f) => $(FALTA[f].foco).setAttribute('aria-invalid', 'true'));
    errores.focus();
  }

  async function calcular() {
    boton.disabled = true;
    try {
      const { perfil, celda } = await lector.leer();
      const r = ejecutar(perfil, celda, datos);
      mostrarFaltantes(r.kano.faltantes);
      $('#anuncio').textContent = '';
      zona.hidden = r.estado === 'faltan_datos';
      zona.classList.remove('desactualizado');
      zona.replaceChildren(...pintarResultados(r, datos, {
        relajar,
        revisarAhp: () => $('#campo-ahp').focus(),
      }));
      if (!zona.hidden) {
        $('h2', zona).focus({ preventScroll: true });
        zona.scrollIntoView();
      }
    } finally {
      boton.disabled = false;
    }
  }

  function relajar({ motivo, valor_minimo }: Sugerencia) {
    if (motivo === 'cupos') $<HTMLInputElement>('#solo_con_cupos').checked = false;
    else $<HTMLInputElement>(motivo === 'tiempo' ? '#tiempo_max' : '#presupuesto').value = String(valor_minimo);
    void calcular();
  }

  formulario.addEventListener('submit', (e) => {
    e.preventDefault();
    void calcular();
  });
  formulario.addEventListener('input', () => {
    if (zona.hidden || zona.classList.contains('desactualizado')) return;
    zona.classList.add('desactualizado');
    $('#anuncio').textContent = 'Cambiaste tus datos. Vuelve a calcular para actualizar el ranking.';
  });

  if (datos.fecha) $('#fecha-datos').textContent = `Datos al ${fecha(datos.fecha)}.`;
  $('#bajada').textContent =
    `Cuéntanos de ti y ordenamos ${datos.talleres.length} talleres de la Corporación de Deportes según lo que te conviene.`;
  boton.disabled = false;
}

cargarDatos().then(iniciar).catch(() => {
  const aviso = $('#error-datos');
  aviso.textContent = 'No pudimos cargar los talleres. Recarga la página en unos minutos.';
  aviso.hidden = false;
});
