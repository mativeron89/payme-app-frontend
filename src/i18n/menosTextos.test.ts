import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { EN } from './en';

// D1279 · además de la prueba de cada vista, proteger el texto que orienta,
// da permiso o advierte. Se exige el uso en su pantalla, no sólo en el diccionario.
const conservados: Record<string, string[]> = {
  "screens/viajes/QueVisitar.tsx": [
    "Armando tu recorrido…",
  ],
  "screens/CuentasConectadas.tsx": [
    "Elige tu cuenta de Google.",
    "Escribe tu contraseña de PayMe.",
  ],
  "screens/viajes/AgregarVisita.tsx": [
    "No tienes permiso para agregarlo.",
  ],
  "screens/viajes/FormularioVisita.tsx": [
    "Mi ubicación",
    "Otra zona",
    "Uso tu ubicación sólo para armar este recorrido. PayMe no la guarda.",
    "Para usar tu ubicación, permítela en tu navegador.",
    "Una ciudad o un barrio. No escribas direcciones ni datos personales.",
  ],
  "screens/viajes/Itinerario.tsx": [
    "Mostrar en Inicio",
    "Alojamiento",
  ],
  "screens/viajes/ImportarPlan.tsx": [
    "No encontré actividades. Revisa las columnas.",
    "Máximo 300 actividades. Quita filas.",
    "No pude agregar el itinerario. Vuelve a importarlo desde Configuración.",
    "Reemplazar todo",
  ],
  "screens/viajes/ColumnasPlan.tsx": [
    "Elige la columna de la fecha.",
    "No se usa esta columna en todo el plan.",
    "No se usa · {0}",
  ],
  "screens/viajes/ConfiguracionDelViaje.tsx": [
    "Esa fecha cierra el viaje; sólo puede quien lo creó.",
    "Los gastos cargados no cambian de moneda.",
    "La ven sólo los miembros del viaje.",
  ],
  "screens/viajes/BuscadorDeMiembros.tsx": [
    "Nombre o @usuario",
    "Busca en Amigos o escribe @usuario",
  ],
  "screens/viajes/ViajeScreen.tsx": [
    "Sigue abierto.",
    "Ya no se podrán cargar tickets.",
    "Se pasan a pesos así:",
    "Se avisa a todos.",
    "Ya no vas a ver los tickets de este viaje.",
    "PayMe no mueve dinero. Cada uno transfiere desde su banco y lo marca aquí.",
    "Queda como pagado y no se puede deshacer.",
    "Le vamos a avisar a {1} y el aviso no se puede retirar.",
  ],
  "screens/viajes/CargaManualScreen.tsx": [
    "Se divide entre los marcados.",
    "No sabemos si es con decimales o con miles. Escríbelo sin separador de miles: 1250 o 12.50.",
    "Es un gasto personal: sólo lo ves tú y no suma al total del viaje.",
  ],
  "screens/viajes/TicketNuevoScreen.tsx": [
    "Lo cargaste el {0} a las {1}.",
    "{0} lo cargó el {1} a las {2} como pagador.",
    "El pago completo queda a nombre de quien pagó.",
    "Invitas tú, nadie te debe",
  ],
  "screens/viajes/ticketView.ts": [
    "Desmarca a quien no estuvo.",
  ],
  "screens/viajes/NotasScreen.tsx": [
    "Todos lo ven; sólo tú lo editas.",
    "Escribir nota",
  ],
  "screens/CreateMesaFlow.tsx": [
    "Deja sólo el ticket",
    "Ticket completo y con luz",
    "Necesitamos el ticket con precios.",
    "Voluntaria; se reparte según lo que consumió cada quien.",
    "La mesa sigue abierta.",
    "Llegaste al límite de 30 fotos por hoy. Puedes cargar los platos a mano.",
    "Una mesa admite hasta 100 platos. Quita algunos para continuar.",
    "Cada uno lo suyo",
    "En partes iguales",
    "Pagar el total",
    "Código de la mesa",
    "Saca la parte siguiente. Deja que se repitan una o dos líneas.",
    "PayMe guarda la foto de este ticket para que la veas después en Mesas.",
    "Checa que el total coincida con el total del ticket",
  ],
  "screens/MesaDetailView.tsx": [
    "Guardado. Si cambias algo, toca «Continuar».",
    "Si cierras ahora, esos platos quedan fuera de las partes.",
    "No se puede reabrir: para seguir, abre una mesa nueva.",
    "Quienes reciben una parte ya no podrán corregirla.",
  ],
  "screens/estadoDeLaMesaView.ts": [
    "Cuando se elija todo, la mesa se cierra sola.",
  ],
  "components/UnirmeConCodigo.tsx": [
    "Escribe el código de la mesa",
    "Entras cuando te acepten.",
    "Reintentando. No mandes otra solicitud.",
    "Hay muchas solicitudes. Avisa a quien la abrió.",
  ],
  "screens/AvisosScreen.tsx": [
    "Mira lugares cerca para lo de siempre.",
    "No tienes avisos.",
  ],
  "screens/SocialScreen.tsx": [
    "Todavía no tienes grupos.",
    "Si tiene PayMe, le va a llegar tu solicitud",
    "Por privacidad no mostramos a quién hasta que acepte.",
  ],
  "components/PuertaArroba.tsx": [
    "Puedes cambiarlo una vez cada 30 días.",
    "Es cómo te van a encontrar tus amigos en PayMe, sin usar tu correo.",
  ],
  "screens/NotificacionesScreen.tsx": [
    "Este aviso no se puede apagar.",
    "Se cobró tu garantía",
  ],
  "screens/EstadisticasScreen.tsx": [
    "{0} vs. {1}",
    "Cocinas: datos © colaboradores de OpenStreetMap (ODbL)",
  ],
  "screens/EvolucionScreen.tsx": [
    "Promedio de 6 meses, incluido este.",
  ],
  "screens/TusRestaurantesScreen.tsx": [
    "Visitas con propina; platos sin ella.",
  ],
  "screens/QueComesScreen.tsx": [
    "Sin propina.",
    "Con propina.",
  ],
  "screens/viajes/ResultadoVisita.tsx": [
    "Este recorrido sigue disponible.",
    "Prueba más tarde.",
    "Cambia de zona o de transporte.",
    "Prueba con otra zona.",
    "Prueba otra vez.",
    "Tardó demasiado. Prueba otra vez.",
    "© colaboradores de OpenStreetMap",
  ],
  "screens/viajes/SelectorDeMoneda.tsx": [
    "Cambiaste la moneda de este gasto. El número no se convierte.",
  ],
  "screens/viajes/BalanceScreen.tsx": [
    "Aquí ves cuánto pagó cada persona, no cuánto le corresponde consumir.",
    "Se borra del viaje y no se puede recuperar.",
  ],
  "screens/viajes/TicketScreen.tsx": [
    "Este ticket tiene un descuento de {0} que se reparte entre todos.",
  ],
  "screens/viajes/ViajeCerradoScreen.tsx": [
    "Incluye {0} que se te asignó al cerrar.",
  ],
  "components/TicketDigitalDialog.tsx": [
    "Detalle registrado en PayMe. No es factura ni comprobante de pago.",
  ],
  "components/SeccionPrivacidad.tsx": [
    "Opcional. PayMe analiza, sin tu nombre, cómo se consume en las mesas. No llega a restaurantes ni a otros usuarios. Puedes apagarlo.",
  ],
  "screens/LoginScreen.tsx": [
    "Confirma y toca «Crear mi cuenta».",
    "Escribe tu nombre.",
    "Toca «Continuar con Google» otra vez.",
  ],
  "components/CasillasDePermisos.tsx": [
    "Acepto los",
    "términos y condiciones",
  ],
  "screens/AvisoSinMesas.tsx": [
    "No tienes mesas abiertas",
  ],
  "screens/viajes/ViajesScreen.tsx": [
    "Crear viaje",
  ],
  "screens/viajes/avisosDeViajeVista.tsx": [
    "Aceptar",
  ],
  "screens/viajes/CorregirTicket.tsx": [
    "Servicio, descuentos e IVA",
  ],
  "components/VisorDelTicket.tsx": [
    "Pellizca o toca dos veces para hacer zoom.",
  ],
  "components/CodigoQr.tsx": [
    "QR para unirse a la mesa {0}",
  ],
  "preferences/RegionSettingsPanel.tsx": [
    "Zona horaria",
  ],
  "instalar/GuiaAgregarAInicio.tsx": [
    "Agrega PayMe a tu inicio",
  ],
  "components/LemaDelIngreso.tsx": [
    "Divide la cuenta con tus amigos, desde donde quieras",
  ],
};

for (const [ruta, textos] of Object.entries(conservados)) {
  it(`D1279 · ${ruta} conserva los textos necesarios`, () => {
    const fuente = readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
    for (const texto of textos) {
      expect(fuente, texto).toContain("t('" + texto + "'");
      expect(EN[texto], texto).toBeTruthy();
    }
  });
}

const traducciones = [
  ["Este recorrido sigue disponible.", "This route is still available."],
  ["Prueba más tarde.", "Try again later."],
  ["Cambia de zona o de transporte.", "Change area or transport."],
  ["Prueba con otra zona.", "Try another area."],
  ["Prueba otra vez.", "Try again."],
  ["Tardó demasiado. Prueba otra vez.", "It took too long. Try again."],
  ["No tienes permiso para agregarlo.", "You don’t have permission to add it."],
  ["Deja sólo el ticket", "Keep only the receipt"],
  ["Ticket completo y con luz", "Whole receipt, good light"],
  ["Necesitamos el ticket con precios.", "We need the receipt with prices."],
  ["Voluntaria; se reparte según lo que consumió cada quien.", "Optional; split by what each person had."],
  ["La mesa sigue abierta.", "The table is still open."],
  ["Elige tu cuenta de Google.", "Choose your Google account."],
  ["Escribe tu contraseña de PayMe.", "Enter your PayMe password."],
  ["Confirma y toca «Crear mi cuenta».", "Confirm and tap “Create my account”."],
  ["Escribe tu nombre.", "Enter your name."],
  ["Toca «Continuar con Google» otra vez.", "Tap “Continue with Google” again."],
  ["Llegaste al límite de 30 fotos por hoy. Puedes cargar los platos a mano.", "You've reached today's limit of 30 photos. You can add the dishes by hand."],
  ["Una mesa admite hasta 100 platos. Quita algunos para continuar.", "A table can have up to 100 dishes. Remove some to continue."],
  ["Mi ubicación", "My location"],
  ["Otra zona", "Another area"],
  ["Mostrar en Inicio", "Show on Home"],
  ["Máximo 300 actividades. Quita filas.", "Maximum 300 activities. Remove rows."],
  ["Elige la columna de la fecha.", "Pick the date column."],
  ["Esa fecha cierra el viaje; sólo puede quien lo creó.", "That date closes the trip; only its creator can."],
  ["Los gastos cargados no cambian de moneda.", "Existing expenses keep their currency."],
  ["Nombre o @usuario", "Name or @username"],
  ["Sigue abierto.", "It stays open."],
  ["Ya no se podrán cargar tickets.", "No more receipts can be added."],
  ["Se pasan a pesos así:", "Converted to pesos at:"],
  ["Se avisa a todos.", "Everyone is notified."],
  ["Se divide entre los marcados.", "Split among those checked."],
  ["Lo cargaste el {0} a las {1}.", "You added it on {0} at {1}."],
  ["{0} lo cargó el {1} a las {2} como pagador.", "{0} added it on {1} at {2} as payer."],
  ["Desmarca a quien no estuvo.", "Uncheck who wasn’t there."],
  ["Todos lo ven; sólo tú lo editas.", "Everyone sees it; only you edit it."],
  ["Guardado. Si cambias algo, toca «Continuar».", "Saved. If you change it, tap “Continue”."],
  ["Entras cuando te acepten.", "You’ll get in once accepted."],
  ["Reintentando. No mandes otra solicitud.", "Retrying. Don’t send another request."],
  ["Hay muchas solicitudes. Avisa a quien la abrió.", "Too many requests. Tell whoever opened it."],
  ["Todavía no tienes grupos.", "No groups yet."],
  ["Este aviso no se puede apagar.", "This alert can’t be turned off."],
  ["{0} vs. {1}", "{0} vs. {1}"],
  ["Promedio de 6 meses, incluido este.", "6-month average, this month included."],
  ["Visitas con propina; platos sin ella.", "Visits include tip; dishes don’t."],
  ["Sin propina.", "Tip not included."],
  ["Con propina.", "Tip included."],
  ['No pudimos cargar tus amigos.', "We couldn't load your friends."],
  ['No pudimos cargar tus grupos.', "We couldn't load your groups."],
  ['No pudimos cargar tus avisos.', "We couldn't load your notifications."],
  ['No pudimos cargar tus tarjetas.', "We couldn't load your cards."],
  ['Este link venció o ya se usó. Pide otro.', 'This link expired or was already used. Request another one.'],
] as const;

it.each(traducciones)('D1273 y D1279 · %s', (es, en) => {
  expect(EN[es]).toBe(en);
});
