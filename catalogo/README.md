# Catálogo de diseño

Con Node 22 y las dependencias de la app instaladas, empezá en la raíz de la app.
Compilá dentro de `catalogo/` sin heredar variables de la terminal. Usá una carpeta
temporal para la configuración de Storybook y dos archivos vacíos para npm.

```sh
cd catalogo || exit 1
temporal=$(mktemp -d) || exit 1
touch "$temporal/usuario" "$temporal/global" &&
env -i PATH="$PATH" HOME="$temporal" USER="$USER" LOGNAME="$LOGNAME" \
  NPM_CONFIG_USERCONFIG="$temporal/usuario" NPM_CONFIG_GLOBALCONFIG="$temporal/global" \
  sh -ec 'npm ci --ignore-scripts --no-audit --no-fund && npm run build' &&
python3 -m http.server 6006 --bind 127.0.0.1 --directory storybook-static
```

Abrí http://127.0.0.1:6006 y cerrá el servidor con Ctrl+C. Usá el compilado para revisar. El modo de desarrollo consulta novedades y puede escribir historias.

El catálogo es una librería por componente, en tres grupos: `Fundamentos/…` (color, letra, espacios, esquinas, sombras e íconos), `Componentes/…` (las piezas simples) y `Compuestos/…` (lo que se arma con varias). Cada componente es un archivo `historias/<Nombre>.stories.tsx` con su título en uno de esos grupos y una descripción en `parameters.descripcion` que da el nombre habitual en inglés entre paréntesis. La primera historia es «Todas las variantes», una grilla rotulada; después va una historia por variante o eje, con `args` y `argTypes` donde sirva probarla (la marca `tags: ['controles']` abre el panel de controles). Sólo ejemplos sintéticos.

Cada historia declara en `parameters` su `estado` y su `origen`, y el catálogo los muestra como rótulo arriba de la historia y en cada celda de la grilla:

- `aprobado` · Mati la vio en el catálogo y dijo que sí. Sólo vale con su fila en `ratificadas.json`: `id` (nombre de archivo sin .stories.tsx), `historia` (el nombre con que se exporta), `componente` de la app, `fecha` (AAAA-MM-DD), `literal` de Mati, `fuente` (el archivo `DECISION_MATI_….md`), su `sha256` y la `imagen` local que vio, en `imagenes/`. Hoy no hay ninguna.
- `elegido` · lo que Mati ya decidió, sobre imágenes de la app o en una decisión numerada. Su `origen` empieza con la fecha (`25/12/2026 · …`) o con el número de la decisión (`D1023 (28/11/2026): …`). Es una lista cerrada, y sólo entra lo que se leyó en el canon o en el inventario: ante la duda, `propuesto`.
- `propuesto` · todo lo demás. No se inventa: sale de un formato que la app ya tiene y `origen` dice cuál, con su número del inventario o su decisión; si la app no lo tiene, se deriva de lo elegido cambiando lo mínimo y `origen` lo dice.

El menú tiene tres grupos: Fundamentos (color, letra, espacios e íconos), Componentes (las piezas sueltas) y Compuestos (lo que se arma con ellas). Cada componente es una pieza real en `src/piezas/` (su `.tsx`, su hoja con clases `pz-` y su prueba), salvo que ya exista limpio en `src/components/`. Hoy son tres los que se documentan tal cual, sin copiar: el encabezado, la tarjeta de título y el estado vacío. Las piezas todavía no las usa ninguna pantalla: aplicar la librería a la app es otra orden, pantalla por pantalla. En `apoyo/` va lo que comparten las historias: `Rotulo` (el rótulo de estado y el marco de cada historia), `Variantes` y `Variante` (la grilla), `Forzado` (muestra quietos el presionado y el foco de una pieza, sin que la pieza traiga ganchos del catálogo) y lo que arma la vista previa, que carga las mismas hojas y letras que la app. `Valores` es de Fundamentos: lee cada valor de los estilos de la app al mostrarlo, con el nombre de su variable y cuántas reglas la usan.

Una historia importa sólo de `react`, de `../apoyo/` y de `../../src/components/` o `../../src/piezas/`. Nada de pantallas (`src/screens`), de la capa de red (`src/api`), de la sesión ni de un paquete: si la pieza vive en una pantalla, se copia su marcado con las clases de la app. Los textos del catálogo van como los de la app (de tú, «aquí») y sin primera persona; lo que no tiene decisión se rotula «Sin decisión encontrada». Todo esto lo fija `scripts/catalogo.test.ts`.

Lo que en la app ocupa todo el ancho de la pantalla (el encabezado, una lista) se muestra con el ancho real de un teléfono: `telefono={375}` o `telefono={320}` en `Variante`, o `Telefono` de `apoyo/Variantes` en una historia suelta. La muestra lleva su ancho escrito debajo y, si la ventana es más angosta, se desplaza ella: ninguna página se corre de costado. Fuera de eso, una historia no fija anchos de más de 320 px.

Cada actualización requiere revisión e08 del código exacto. Piso de Storybook 10.6.2. Ignorá las sugerencias de actualización de storybook.lock.
