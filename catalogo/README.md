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

Una historia por archivo en `historias/`. Cada pieza empieza en «Por ratificar». Para pasarla a «Ratificado», agregá a `ratificadas.json` su `id` (nombre de archivo sin .stories.tsx), `componente` de la app, `fecha` (AAAA-MM-DD), `literal` de Mati e `imagen` local que vio. Sólo ejemplos sintéticos.

El catálogo tiene tres secciones. «Ratificado» son las piezas que Mati aprobó acá. «Por ratificar/1 · Elegido por Mati» muestra lo que ya eligió, armado como pieza de la app: los botones viven en `src/piezas/` y los encabezados son los de `src/components/AppHeader.tsx`. «Por ratificar/2 · Como está hoy» tiene una página por familia (`Hoy<NN><Nombre>.stories.tsx`) con todos los formatos que la app usa hoy.

Las piezas de `src/piezas/` todavía no las usa ninguna pantalla: una pieza entra a una pantalla recién cuando está ratificada. En `apoyo/` va lo que comparten las historias (`Familia` y `Muestra` para rotular, los estados de un botón) y lo que arma la vista previa, que carga las mismas hojas y letras que la app.

Una historia importa sólo de `react`, de `../apoyo/` y de `../../src/components/` o `../../src/piezas/`. Nada de pantallas (`src/screens`), de la capa de red (`src/api`), de la sesión ni de un paquete: si la pieza vive en una pantalla, se copia su marcado con las clases de la app. Los textos del catálogo van como los de la app (de tú, «aquí») y sin primera persona; lo que no tiene decisión se rotula «Sin decisión encontrada». Todo esto lo fija `scripts/catalogo.test.ts`.

Cada actualización requiere revisión e08 del código exacto. Piso de Storybook 10.6.2. Ignorá las sugerencias de actualización de storybook.lock.
