/** AF-VIAJES · EN de las pantallas de Viajes (viaje). El diseño no trae inglés: lo escribió App Frontend. */
export const EN_VIAJES_VIAJE: Record<string, string> = {
  '¿No te llegaron {0} de {1}?': "Didn't get {0} from {1}?",
  'Le vamos a avisar a {1} y el aviso no se puede retirar.': "We'll let {1} know, and the notice can't be taken back.",
  'Sí, no me llegó': "Yes, I didn't get it",
  'Listo, quedó guardado': "Done, it's saved",

  'Ver la foto del viaje': 'View the trip photo',
  'Foto del viaje {0}': 'Photo of the trip {0}',
  'Aparece en Inicio': 'Shows on Home',
  'Ya aparece en tu Inicio.': 'It now shows on your Home.',
  '{0} días antes': '{0} days before',
  '¿Quitar a {0} del viaje?': 'Remove {0} from the trip?',
  'Ya no verá el viaje. Puedes volver a invitar a {0} cuando quieras.': 'They will no longer see the trip. You can invite {0} again anytime.',
  'Quitaste a {0} del viaje.': 'You removed {0} from the trip.',
  'No pudimos quitar a {0}. Prueba de nuevo.': "We couldn't remove {0}. Try again.",
  '{0} es la única persona en un ticket.': '{0} is the only person on a ticket.',
  'No puedes quitar a {0} porque ya tiene consumos o pagos en este viaje.': 'You cannot remove {0} because they already have expenses or payments on this trip.',
  'No puedes quitar a {0} hasta que se resuelvan sus transferencias.': 'You cannot remove {0} until their transfers are settled.',

  // 1g · el viaje abierto. «Escanear ticket», «Pagó {0}» y «Te toca» los usa también el ticket (1i, 1k):
  // viven acá. «Pagaste tú» es de otro archivo de Viajes y «Esperando pagos · faltan {0}» de `listas.ts`.
  'Escanear ticket': 'Scan ticket',
  'Pagó {0}': 'Paid by {0}',
  'Te toca': 'Your share',
  'Ver balance del viaje': 'See trip balance',
  'Falta que elija {0}': '{0} still to choose',
  'Cerrar viaje': 'Close trip',
  'Salir del viaje': 'Leave trip',
  // 1m · cerrar.
  'MXN': 'MXN',
  'Tipo de cambio': 'Exchange rate',
  'No pudimos obtener el tipo de cambio. Escríbelo tú.': "We couldn't get the exchange rate. Enter it yourself.",
  'Tipo de cambio del BCE del {0}.': 'ECB exchange rate of {0}.',
  'Tipo de cambio del BCE del {0}, calculado con el euro.': 'ECB exchange rate of {0}, calculated via the euro.',
  'Manual (editado)': 'Manual (edited)',
  'Escribe un número mayor que 0.': 'Enter a number greater than 0.',
  'Usa hasta 6 decimales.': 'Use up to 6 decimals.',
  'El máximo es 100000.': 'The maximum is 100000.',
  'Al cerrar, PayMe pasa los gastos a pesos con estos tipos de cambio.': 'When you close, PayMe converts the expenses to pesos with these exchange rates.',
  'Tipo de cambio de {0}': '{0} exchange rate',
  'Algo cambió en el viaje. Revisa los tipos de cambio.': 'Something changed in the trip. Check the exchange rates.',
  '¿Cerrar {0}?': 'Close {0}?',
  'Ya no se pueden cargar tickets. PayMe calcula lo que debe cada uno y sugiere quién le transfiere a quién.':
    "No more tickets can be added. PayMe works out what each person owes and suggests who transfers to whom.",
  '{0} todavía no eligió en {1} del {2}. Si cierras ahora, los {3} que faltan se le asignan a {4}.':
    "{0} hasn't chosen yet at {1} on {2}. If you close now, the remaining {3} is assigned to {4}.",
  '{0} todavía no eligieron en {1} del {2}. Si cierras ahora, los {3} que faltan se reparten en partes iguales entre {4}.':
    "{0} haven't chosen yet at {1} on {2}. If you close now, the remaining {3} is split equally between {4}.",
  'Todavía no elegiste en {0} del {1}. Si cierras ahora, los {2} que faltan se te asignan a ti.':
    "You haven't chosen yet at {0} on {1}. If you close now, the remaining {2} is assigned to you.",
  'Todos eligieron lo suyo en los {0} tickets.': 'Everyone chose their items on the {0} tickets.',
  'Todos eligieron lo suyo en el ticket.': 'Everyone chose their items on the ticket.',
  'tú': 'you',
  'Les avisamos a todos que cerraste el viaje.': "We'll let everyone know you closed the trip.",
  'Revisar tickets': 'Review tickets',
  // Salir y 1q.
  '¿Salir de {0}?': 'Leave {0}?',
  'Ya no vas a ver los tickets de este viaje.': "You won't see this trip's tickets anymore.",
  'Saliste de {0}.': 'You left {0}.',
  'Todavía no puedes salir de {0}': "You can't leave {0} yet",
  'Ya elegiste consumos en {0} tickets. Podrás salir cuando se cierre el viaje y tus transferencias estén confirmadas.':
    "You already chose items on {0} tickets. You'll be able to leave once the trip is closed and your transfers are confirmed.",
  'Ya elegiste consumos en 1 ticket. Podrás salir cuando se cierre el viaje y tus transferencias estén confirmadas.':
    "You already chose items on 1 ticket. You'll be able to leave once the trip is closed and your transfers are confirmed.",
  'Ya elegiste consumos en este viaje. Podrás salir cuando se cierre el viaje y tus transferencias estén confirmadas.':
    "You already chose items on this trip. You'll be able to leave once the trip is closed and your transfers are confirmed.",
  'Tienes 1 transferencia sin confirmar. Podrás salir cuando esté confirmada.':
    'You have 1 unconfirmed transfer. You can leave once it is confirmed.',
  'Tienes {0} transferencias sin confirmar. Podrás salir cuando todas estén confirmadas.':
    'You have {0} unconfirmed transfers. You can leave once they are all confirmed.',
  'Eres la única persona en un ticket. Pide que marquen a alguien más.':
    "You're the only person on a ticket. Ask someone to mark another person.",
  'Pagaste un ticket de este viaje. Podrás salir cuando se cierre el viaje y quede todo pagado.':
    "You paid a ticket on this trip. You'll be able to leave once the trip is closed and everything is paid.",
  'Estás entre los que estuvieron en un ticket en partes iguales. Podrás salir cuando se cierre el viaje y quede todo pagado.':
    "You're among the people on a ticket split equally. You'll be able to leave once the trip is closed and everything is paid.",
  // 1n · 1o · 1p · esperando pagos.
  'Gasto del grupo {0}': 'Group spending {0}',
  'Transferencias sugeridas · {0}': 'Suggested transfers · {0}',
  'Tú le transfieres {0} a {1}': 'You transfer {0} to {1}',
  '{0} le transfiere {1} a {2}': '{0} transfers {1} to {2}',
  'Hazla desde tu banco y márcala aquí.': 'Make it from your bank and mark it here.',
  'Ya pagué': 'I paid',
  'Esperando que {0} confirme': 'Waiting for {0} to confirm',
  'Pendiente': 'Pending',
  'Anulada: una de las cuentas se dio de baja.': 'Voided: one of the accounts was deleted.',
  'PayMe no mueve dinero. Cada uno transfiere desde su banco y lo marca aquí.':
    "PayMe doesn't move money. Each person transfers from their bank and marks it here.",
  'Te transfieren': 'Transfers to you',
  '{0} marcó que te pagó. Revisa tu banco y confírmalo.': '{0} marked that they paid you. Check your bank and confirm it.',
  'No me llegó': "I didn't get it",
  'Recibí': 'I got it',
  // D809 #15 · confirmar siempre antes de registrar lo recibido.
  '¿Recibiste {0} de {1}?': 'Did you receive {0} from {1}?',
  'Queda como pagado y no se puede deshacer.': "It will be marked as paid and can't be undone.",
  'Sí, recibí': 'Yes, I received it',
  'Faltan {0} de {1}': '{0} of {1} left',
  'transferencias': 'transfers',
  'Cuando todas estén pagadas, el viaje pasa a Cerrados.': 'Once they are all paid, the trip moves to Closed.',
  '{0} quedó cerrado. Todos pagaron y ya está en Cerrados.': '{0} is closed. Everyone paid and it is now in Closed.',
  // 1l · el balance en vivo.
  // D245 · la pantalla del viaje y Balance, más simples; D244 · la carga manual.
  'Agregar gasto': 'Add expense',
  'Consumos': 'Expenses',
  'Todavía no hay consumos.': 'No expenses yet.',
  // D256 · eliminar un ticket o un gasto desde Consumos.
  // D388 · pregunta antes de invocar el borrado existente.
  'Ticket eliminado': 'Receipt deleted',
  'Gasto eliminado': 'Expense deleted',
  'Ya no estaba': 'It was already gone',
  'El viaje ya no está abierto': 'The trip is no longer open',
  'Sólo pueden eliminarlo quien lo cargó o quien lo pagó.': 'Only the person who added it or who paid can delete it.',
  'No pudimos eliminarlo. Prueba de nuevo.': "We couldn't delete it. Try again.",
  'Pagó': 'Paid',
  'Descripción': 'Description',
  'Por ejemplo: gasolina': 'For example: gas',
  'Monto': 'Amount',
  '¿Entre quiénes?': 'Split between',
  'Se divide entre los marcados. Desmarca a quien no va.': "It's split among those checked. Uncheck anyone who isn't in.",
  'Total {0}': 'Total {0}',
  'Cargaste el gasto.': 'You added the expense.',
  // D280 → D291 · «+ Gasto», unido a la burbuja del viaje en Inicio.
  'Gasto': 'Expense',
  // D291 · el aria-label del cuadrado «+ Gasto» (opción 2a).
  'Cargar un gasto a mano en {0}': 'Add a manual expense to {0}',
  // D279 · donde estaban «Cerrar viaje» y «Salir del viaje»: «Toca el [cámara] para cargar un ticket».
  'para cargar un ticket': 'to add a ticket',
  // F-03 · un monto como «1.250» se puede leer de dos formas: no se adivina.
  'No sabemos si es con decimales o con miles. Escríbelo sin separador de miles: 1250 o 12.50.':
    "We can't tell if that has decimals or thousands. Write it without a thousands separator: 1250 or 12.50.",
  'Escanear ticket para {0}': 'Scan a ticket for {0}',
  // D276-1 · dos viajes cubren hoy: la cámara de Nueva pregunta a cuál.
  '¿Para qué viaje?': 'Which trip is it for?',
  'Escanear ticket para un viaje': 'Scan a ticket for a trip',
  // D276-3 · el chip del gasto personal en mi lista del viaje.
  'Personal': 'Personal',
  'Ticket para {0}': 'Ticket for {0}',
  'Alguien ya no está en el viaje. Revisa entre quiénes.': 'Someone is no longer on the trip. Check who it is split among.',
  // D255-8 · Configuración del viaje.
  // D297 · el engranaje de la tarjeta de título (sólo el ícono: es su nombre accesible).
  'Configuración del viaje': 'Trip settings',
  'Agregar miembros': 'Add members',
  'Ya están en el viaje': 'Already on the trip',
  'Le mandamos la invitación a {0}.': 'We sent {0} an invitation.',
  'Invitados': 'Invited',
  'Falta que acepte': "Hasn't accepted yet",
  'Nombre y fechas': 'Name and dates',
  'Color': 'Color',
  'Foto': 'Photo',
  // D255 tramo 2 · nombre, fechas, color y foto del viaje.
  'Azul': 'Blue',
  'Verde': 'Green',
  'Violeta': 'Violet',
  'Rojo': 'Red',
  'Naranja': 'Orange',
  'Turquesa': 'Teal',
  'Sin color': 'No color',
  'Guardamos los cambios.': 'Changes saved.',
  'Listo: el viaje tiene foto nueva.': 'Done: the trip has a new photo.',
  'Quitamos la foto del viaje.': 'We removed the trip photo.',
  'La ven sólo los miembros del viaje.': 'Only trip members can see it.',
  'Cambiar la foto': 'Change the photo',
  'Elegir foto': 'Choose photo',
  'Muchas fotos seguidas. Prueba en unos minutos.': 'Too many photos in a row. Try again in a few minutes.',
  'Esa foto no sirve: usa una JPG, PNG o WEBP de hasta 5 MB.': "That photo won't work: use a JPG, PNG, or WEBP up to 5 MB.",
  // D279 · cerrar sólo quien lo creó (403 `viaje_not_creator`).
  'Sólo quien creó el viaje puede cerrarlo.': 'Only the person who created the trip can close it.',
  'Sólo quien creó el viaje cambia la hora de cierre.': 'Only the person who created the trip can change the closing time.',
  'Con esa fecha el viaje se cerraría ahora, y eso sólo lo hace quien lo creó.': 'With that date the trip would close now, and only the person who created it can do that.',
  // D281 · Balance › Consumos, el mismo lugar en una fila.
  '{0} veces': '{0} times',
  'Falta que elijan': 'Still to choose',
  'Las veces en {0}': 'Times at {0}',
};
