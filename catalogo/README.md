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

Cada actualización requiere revisión e08 del código exacto. Piso de Storybook 10.6.2. Ignorá las sugerencias de actualización de storybook.lock.
