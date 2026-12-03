import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const SCRIPT = join(AQUI, 'auditar-secretos.sh');
const entornoGit = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const temporales: string[] = [];

function git(dir: string, ...args: string[]): string {
  const result = spawnSync('git', args, { cwd: dir, env: entornoGit, encoding: 'utf8' });
  expect(result.status, `${result.stderr}\n${result.stdout}`).toBe(0);
  return result.stdout.trim();
}

function repoConCambio(lineaAgregada: string): { dir: string; base: string } {
  const dir = mkdtempSync(join(tmpdir(), 'payme-secret-gate-'));
  temporales.push(dir);
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  mkdirSync(join(dir, 'src'), { recursive: true });
  copyFileSync(SCRIPT, join(dir, 'scripts', 'auditar-secretos.sh'));
  writeFileSync(join(dir, 'README.md'), 'baseline\n');
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.email', 'probe@payme.invalid');
  git(dir, 'config', 'user.name', 'PayMe probe');
  git(dir, 'add', '--', 'README.md', 'scripts/auditar-secretos.sh');
  git(dir, 'commit', '-qm', 'baseline');
  const base = git(dir, 'rev-parse', 'HEAD');
  writeFileSync(join(dir, 'src', 'probe.tsx'), `${lineaAgregada}\n`);
  git(dir, 'add', '--', 'src/probe.tsx');
  git(dir, 'commit', '-qm', 'cambio');
  return { dir, base };
}

function repoConArchivos(archivos: Record<string, string>): { dir: string; base: string } {
  const dir = mkdtempSync(join(tmpdir(), 'payme-secret-fixtures-'));
  temporales.push(dir);
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  copyFileSync(SCRIPT, join(dir, 'scripts', 'auditar-secretos.sh'));
  writeFileSync(join(dir, '.keep'), 'baseline\n');
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.email', 'probe@payme.invalid');
  git(dir, 'config', 'user.name', 'PayMe probe');
  git(dir, 'add', '--', '.keep', 'scripts/auditar-secretos.sh');
  git(dir, 'commit', '-qm', 'baseline');
  const base = git(dir, 'rev-parse', 'HEAD');
  for (const [ruta, contenido] of Object.entries(archivos)) {
    const destino = join(dir, ruta);
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, contenido);
  }
  git(dir, 'add', '--', ...Object.keys(archivos));
  git(dir, 'commit', '-qm', 'fixtures');
  return { dir, base };
}

afterEach(() => {
  for (const dir of temporales.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('auditoría de secretos', () => {
  const fixturePaths = [
    'src/api/mock/seedData.ts',
    'e2e/social-auth.spec.ts',
    'src/api/http.session.test.ts',
  ] as const;

  function lineasSinteticas(ruta: typeof fixturePaths[number]): string {
    const lineas = readFileSync(join(RAIZ, ruta), 'utf8').split('\n').filter((linea) =>
      linea.includes("['payme', 'mock', 'recovery', 'token'")
      || linea.includes("access_token: ['access', 'origin', 'a']")
      || linea.includes("refresh_token: ['refresh', 'origin', 'a']"));
    expect(lineas.length, `no se encontró el fixture sintético en ${ruta}`).toBeGreaterThan(0);
    return `${lineas.join('\n')}\n`;
  }

  it('los tres fixtures reales usan composición sintética y el gate los acepta juntos', () => {
    const archivos = Object.fromEntries(
      fixturePaths.map((ruta) => [ruta, lineasSinteticas(ruta)]),
    );
    const { dir, base } = repoConArchivos(archivos);
    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0);
  });

  it.each(fixturePaths)('un secreto real vecino sigue rojo dentro de %s', (ruta) => {
    const key = ['api', 'key'].join('_');
    const value = ['valor', 'plausible', 'que', 'no', 'es', 'fixture'].join('_');
    const contenido = `${lineasSinteticas(ruta)}const ${key} = '${value}';\n`;
    const { dir, base } = repoConArchivos({ [ruta]: contenido });
    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, `el fixture eximió un secreto vecino en ${ruta}`).toBe(1);
  });

  it('reconvertir por un carácter la composición a asignación literal no queda autorizado', () => {
    const key = ['recovery', 'token'].join('_');
    const value = ['payme', 'mock', 'recovery', 'token', '0000000000000002'].join('-');
    const { dir, base } = repoConCambio(`const ${key} = '${value}';`);
    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, 'el valor vecino quedó permitido como familia genérica').toBe(1);
  });

  it('un password real no se vuelve benigno por usar el mismo texto que autocomplete', () => {
    // Se construye para que el instrumento pueda auditar este mismo commit sin
    // confundir el fixture del test con una credencial agregada al producto.
    const tokenHtml = ['current', 'password'].join('-');
    const linea = ['const password', ` = '${tokenHtml}';`].join('');
    const { dir, base } = repoConCambio(linea);

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, 'la excepción de autocomplete ocultó un password asignado').toBe(1);
  });

  it('los tokens HTML de autocomplete, por sí solos, siguen siendo benignos', () => {
    const { dir, base } = repoConCambio(
      "const input = { autoComplete: mode === 'login' ? 'current-password' : 'new-password' };",
    );

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
    expect(result.status).toBe(0);
  });

  it('la clave unida por guion NO queda exenta: el guion es de la clave, no del valor', () => {
    // `db-password: "…"` es de las dos formas más comunes de escribir una clave
    // en configuración. El límite izquierdo excluía TODO identificador unido por
    // `-` para dejar pasar `current-password`, y de paso dejaba pasar esto.
    // Se arma en runtime: escrito literal, el fixture sería un valor con forma
    // de secreto en el diff que este mismo gate audita.
    const clave = ['db', 'password'].join('-');
    const valor = ['valor', 'sintetico', 'largo'].join('_');
    const { dir, base } = repoConCambio(`${clave}: '${valor}'`);

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, `el límite por guion omitió ${clave}`).toBe(1);
  });

  it('la clave en MAYÚSCULAS conserva la guarda: la búsqueda no puede ser sensible al caso', () => {
    // `DB_PASSWORD="…"` es la forma canónica de una variable de entorno, y la
    // alternancia sólo listaba minúsculas con `grep -E`, que distingue el caso.
    const clave = ['DB', 'PASSWORD'].join('_');
    const valor = ['valor', 'sintetico', 'largo'].join('_');
    const { dir, base } = repoConCambio(`${clave}='${valor}'`);

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, `la búsqueda sensible al caso omitió ${clave}`).toBe(1);
  });

  it('la línea REAL de LoginScreen con autocomplete ternario sigue sin disparar', () => {
    // Caso inocente tomado de `src/screens/LoginScreen.tsx:202`, textual salvo el
    // armado en runtime. Es la ÚNICA ocurrencia de estos tokens en `src/`, y es
    // la que el límite por guion protegía: al cerrar los dos agujeros de arriba
    // hay que acreditar que ésta no se convirtió en falso positivo.
    const actual = ['current', 'password'].join('-');
    const nuevo = ['new', 'password'].join('-');
    const { dir, base } = repoConCambio(
      `          autoComplete={mode === 'login' ? '${actual}' : '${nuevo}'}`,
    );

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
    expect(result.status, 'cerrar los agujeros convirtió la línea real en falso positivo').toBe(0);
  });

  it('la clave ENTRE COMILLAS con forma de JSON se marca', () => {
    // El formato del artefacto que filtra de verdad: nadie pega una variable
    // suelta, pega un archivo de configuración entero. `"clave": "valor"` es
    // estructuralmente idéntico al ternario de `autocomplete`, así que acá el
    // límite izquierdo no alcanza y desempata el VALOR.
    const clave = ['db', 'password'].join('-');
    const valor = ['valor', 'sintetico', 'largo'].join('_');
    const { dir, base } = repoConCambio(`  "${clave}": "${valor}",`);

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, `la clave citada ${clave} pasó sin marcar`).toBe(1);
  });

  it('el desempate por valor es por COINCIDENCIA, no por línea', () => {
    // Si el token benigno eximiera la línea entera, una sola línea con el
    // ternario de `autoComplete` alcanzaría para colar un JSON con la clave
    // real al lado. Es el mismo principio que ya fija el caso de `sk_live`,
    // aplicado al desempate nuevo.
    const actual = ['current', 'password'].join('-');
    const nuevo = ['new', 'password'].join('-');
    const clave = ['db', 'password'].join('-');
    const valor = ['valor', 'sintetico', 'largo'].join('_');
    const { dir, base } = repoConCambio(
      `<input autoComplete={x ? '${actual}' : '${nuevo}'} data-cfg='{"${clave}": "${valor}"}' />`,
    );

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, 'el token benigno eximió la línea y ocultó la clave citada').toBe(1);
  });

  it.each(['db_password', 'client_secret', 'auth_token'])(
    'los identificadores compuestos %s conservan la guarda',
    (identifier) => {
      const value = ['valor', 'sintetico', 'largo'].join('_');
      const { dir, base } = repoConCambio(`const ${identifier} = '${value}';`);

      const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
        cwd: dir,
        env: entornoGit,
        encoding: 'utf8',
      });

      expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
      expect(result.status, `el límite omitió ${identifier}`).toBe(1);
    },
  );

  it.each(['password', 'secret', 'token'])(
    'una asignación %s en columna cero conserva la guarda',
    (identifier) => {
      const value = ['valor', 'sintetico', 'largo'].join('_');
      const { dir, base } = repoConCambio(`${identifier}='${value}';`);

      const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
        cwd: dir,
        env: entornoGit,
        encoding: 'utf8',
      });

      expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
      expect(result.status, `el marcador + consumió el inicio de ${identifier}`).toBe(1);
    },
  );

  /**
   * AF-11 · el auditor reconoce identificadores en ESPAÑOL, sin distinguir
   * mayúsculas ni acentos, como prefijo, sufijo o palabra completa.
   *
   * 🔴 Hallazgo medido al construir esta guarda, no supuesto: una clase de
   * corchetes `[nñ]` para tolerar `contraseña`/`contrasena` pasaba en la
   * sesión de desarrollo (cuyo `grep` es en realidad `ugrep`, vía un shim del
   * harness) y FALLABA bajo `/usr/bin/grep` real (BSD grep, locale `C`): una
   * clase con un carácter UTF-8 de 2 bytes sólo consume el primero, y la
   * letra siguiente del patrón nunca encuentra el segundo. `spawnSync('bash',
   * …)` sí ejercita el binario real —por eso estos tests corren así y no con
   * un `grep` suelto de la sesión— y por eso el fix final es alternancia de
   * palabras completas (`contrasena|contraseña|contraseÑa`), no una clase de
   * corchetes con acento adentro.
   */
  it.each([
    ['contraseñaUsuario', 'contraseña con ñ, como prefijo de un compuesto'],
    ['contrasenaUsuario', 'contrasena sin ñ, como prefijo de un compuesto'],
    ['CONTRASENA', 'CONTRASENA, mayúsculas sin acento (el hallazgo original de AF-09)'],
    ['CONTRASEÑA', 'CONTRASEÑA, mayúsculas CON acento'],
    ['secreto', 'secreto, palabra completa'],
    ['credencialAdmin', 'credencial como prefijo'],
  ])('%s (%s) se marca como VALOR con forma de secreto', (identifier) => {
    const value = ['valor', 'sintetico', 'largo'].join('_');
    const { dir, base } = repoConCambio(`const ${identifier} = '${value}';`);

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, `el identificador en español ${identifier} no se marcó`).toBe(1);
  });

  it('la clave citada en español, con forma de JSON, también se marca', () => {
    // 🔴 Mismo molde que "la clave ENTRE COMILLAS con forma de JSON se marca"
    // más arriba: la palabra va DETRÁS de una variable (`${clave}`), nunca
    // escrita directo en el template literal. `auditar-secretos.sh` audita
    // este mismo repo, y `${clave}` no matchea el patrón —el `{` que sigue no
    // es un carácter de identificador—, mientras que escribir
    // `"clave-secreta": "..."` literal en la fuente SÍ lo hace: ese error se
    // cometió acá mismo, se midió auditando este commit contra su padre
    // (`bash scripts/auditar-secretos.sh <padre>`, no sólo el repo temporal
    // del propio test) y se corrigió con este molde, no con concatenación.
    //
    // AF-14 · `clave-secreta` es además, sin cambiarle una letra, el ejemplo
    // exacto de compuesto que la orden pide seguir marcando: esta sonda queda
    // acreditando las dos guardas (la vieja `clave` sin acotar y la nueva
    // `clave` sólo-compuesto la marcan igual), y por eso no se duplica.
    const clave = ['clave', 'secreta'].join('-');
    const valor = ['valor', 'sintetico', 'largo'].join('_');
    const { dir, base } = repoConCambio(`  "${clave}": "${valor}",`);

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, 'la clave citada en español pasó sin marcar').toBe(1);
  });

  /**
   * AF-14 · «clave»/«llave» dejan de marcar como palabra suelta y pasan a
   * marcar SÓLO en compuestos con intención de secreto.
   *
   * Origen: AF-11 midió (`EVIDENCIA_AF_11.md`) que la palabra sola generaba
   * ~20 coincidencias en 9 archivos del árbol completo sin relación con
   * seguridad — claves de `localStorage`, la propiedad `clave` que elige el
   * copy de propina, un UUID de fixture de test. Ninguna era un secreto real.
   *
   * Compuestos exigidos por la orden, sin distinguir mayúsculas, guiones ni
   * camelCase: `clave_secreta`, `clave_privada`, `clave_api`/`api_clave`,
   * `clave_admin`, `clave_maestra`, `clave_acceso`, `clave_cifrado`, y los
   * mismos siete con `llave`. `api_clave`/`api_llave` es el ÚNICO par que
   * admite el orden invertido — es la convención real de `api_key`, y
   * ningún otro sufijo se nombra así en el código de este repo.
   */
  describe('«clave»/«llave» sólo en compuestos (AF-14)', () => {
    it.each([
      ['clave_secreta', 'clave + secreta, guion bajo'],
      ['CLAVE-PRIVADA', 'clave + privada, guion y mayúsculas'],
      ['claveAdmin', 'clave + admin, camelCase'],
      ['clave_maestra', 'clave + maestra'],
      ['clave_acceso', 'clave + acceso'],
      ['clave_cifrado', 'clave + cifrado'],
      ['clave_api', 'clave + api, orden clave-primero'],
      ['api_clave', 'api + clave, orden invertido (como api_key)'],
      ['llave_secreta', 'llave + secreta, equivalente de clave'],
      ['llaveMaestra', 'llave + maestra, camelCase'],
      ['api_llave', 'api + llave, orden invertido equivalente'],
    ])('%s (%s) se marca como VALOR con forma de secreto', (identifier) => {
      const value = ['valor', 'sintetico', 'largo'].join('_');
      const { dir, base } = repoConCambio(`const ${identifier} = '${value}';`);

      const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
        cwd: dir,
        env: entornoGit,
        encoding: 'utf8',
      });

      expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
      expect(result.status, `el compuesto ${identifier} no se marcó`).toBe(1);
    });

    describe('«clave»/«llave» sola, como lookup key genérico · no debe marcarse', () => {
      // Los dos ejemplos exactos del hallazgo de AF-11: `idioma.tsx` guarda el
      // idioma bajo una clave de `localStorage`, y `propinaRecibo.ts` elige el
      // copy de propina por la propiedad `clave` de cada variante. Ninguno de
      // los dos tiene relación con seguridad, y con un valor largo real (no
      // uno corto, para no confundir esta guarda con la del literal CORTO de
      // más abajo) siguen sin marcarse.
      it('asignación desnuda: const clave = \'idioma_preferido_usuario\'', () => {
        const { dir, base } = repoConCambio("const clave = 'idioma_preferido_usuario';");

        const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
          cwd: dir,
          env: entornoGit,
          encoding: 'utf8',
        });

        expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
        expect(result.status, 'clave sola como lookup key se marcó como secreto').toBe(0);
      });

      it('propiedad de objeto: { clave: \'propina_recibo_total\' }', () => {
        const { dir, base } = repoConCambio("const x = { clave: 'propina_recibo_total' };");

        const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
          cwd: dir,
          env: entornoGit,
          encoding: 'utf8',
        });

        expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
        expect(result.status, 'clave sola como propiedad se marcó como secreto').toBe(0);
      });

      it('SIN_CLAVE: clave como sufijo de un prefijo, sin compuesto de secreto', () => {
        const { dir, base } = repoConCambio(
          "const SIN_CLAVE = 'payme/signup-rate-limit/sin-clave/v1';",
        );

        const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
          cwd: dir,
          env: entornoGit,
          encoding: 'utf8',
        });

        expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
        expect(result.status, 'SIN_CLAVE se marcó sin ser un compuesto de secreto').toBe(0);
      });

      it('adminClave: el orden invertido NO listado por la orden no cuenta como compuesto', () => {
        // A propósito, distinto de `api_clave`/`api_llave`: la orden sólo
        // admite el orden invertido para `api`, nunca para los otros seis
        // sufijos. `adminClave` (admin antes de clave) queda fuera aunque
        // `clave_admin` (clave antes de admin) sí marque.
        const value = ['valor', 'sintetico', 'largo'].join('_');
        const { dir, base } = repoConCambio(`const adminClave = '${value}';`);

        const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
          cwd: dir,
          env: entornoGit,
          encoding: 'utf8',
        });

        expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
        expect(result.status, 'adminClave se marcó sin ser un compuesto admitido').toBe(0);
      });
    });
  });

  describe('controles negativos en español · no deben marcarse', () => {
    it('literal CORTO en el mismo renglón, convención de LoginScreen.test.tsx', () => {
      const { dir, base } = repoConCambio("const clave = 'corta';");

      const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
        cwd: dir,
        env: entornoGit,
        encoding: 'utf8',
      });

      expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
      expect(result.status, 'un literal corto se marcó como si fuera secreto').toBe(0);
    });

    it('valor compuesto con `.repeat()` no tiene un literal largo real', () => {
      const { dir, base } = repoConCambio("const contraseña = 'ab'.repeat(10);");

      const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
        cwd: dir,
        env: entornoGit,
        encoding: 'utf8',
      });

      expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
      expect(result.status, 'el patrón `.repeat()` se marcó como si fuera secreto').toBe(0);
    });

    it('un nombre sin valor asignado no tiene forma de secreto', () => {
      const { dir, base } = repoConCambio('const credencial = obtenerCredencial();');

      const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
        cwd: dir,
        env: entornoGit,
        encoding: 'utf8',
      });

      expect(`${result.stdout}${result.stderr}`).toContain('cero valores con forma de secreto');
      expect(result.status, 'un identificador sin literal se marcó como si fuera secreto').toBe(0);
    });
  });

  it('un token HTML benigno no puede ocultar un secreto real en la misma línea', () => {
    // Se arma en runtime para que el propio test no contenga un valor con forma
    // de clave y pueda ser auditado por el instrumento que está probando.
    const secretoFalso = ['sk', 'live', 'A'.repeat(24)].join('_');
    const { dir, base } = repoConCambio(
      `const input = { autoComplete: 'current-password', apiKey: '${secretoFalso}' };`,
    );

    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], {
      cwd: dir,
      env: entornoGit,
      encoding: 'utf8',
    });

    expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
    expect(result.status, 'el token benigno eximió la línea completa').toBe(1);
  });

  /**
   * (b′) · AF-17 addendum 1 (Bibliotecario, sha256 `4e99730a…af00`). La prosa
   * de una clave citada se exime SÓLO si la línea es de `contract-mirror/` Y el
   * valor tiene cinco palabras o más. Las dos condiciones son conjuntivas, y
   * cada test de abajo rompe exactamente una.
   *
   * 📌 Los fixtures se ARMAN en runtime —la clave con `join`— porque este
   * archivo también pasa por el auditor: escritos literales, lo pondrían rojo.
   */
  describe('(b′) · prosa del contrato espejado', () => {
    const CLAVE = ['pass', 'word'].join('');
    const CLAVE_ES = ['creden', 'cial'].join('');
    const PROSA = ['la', 'contraseña', 'actual', 'de', 'la', 'cuenta', 'destino'].join(' ');
    const CUATRO_PALABRAS = ['uno', 'dos', 'tres', 'cuatro'].join(' ');
    const SIN_ESPACIOS = ['Zq9', 'vT4', 'mW2', 'kP7'].join('');
    const json = (clave: string, valor: string) => `{\n  "${clave}": "${valor}"\n}\n`;

    function auditar(archivos: Record<string, string>) {
      const { dir, base } = repoConArchivos(archivos);
      const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], { cwd: dir, env: entornoGit, encoding: 'utf8' });
      return { status: result.status, salida: `${result.stdout}${result.stderr}` };
    }

    it('prosa DENTRO del espejo ⇒ verde', () => {
      const r = auditar({ 'contract-mirror/contract/x.json': json(CLAVE, PROSA) });
      expect(r.salida).toContain('cero valores con forma de secreto');
      expect(r.status).toBe(0);
    });

    it('🔴 condición ② · un valor SIN espacios dentro del espejo ⇒ rojo', () => {
      const r = auditar({ 'contract-mirror/contract/x.json': json(CLAVE, SIN_ESPACIOS) });
      expect(r.salida).toContain('clave entre comillas');
      expect(r.status).toBe(1);
    });

    it('🔴 condición ② · cuatro palabras (tres espacios) no alcanzan: el umbral es cinco', () => {
      const r = auditar({ 'contract-mirror/contract/x.json': json(CLAVE, CUATRO_PALABRAS) });
      expect(r.status).toBe(1);
    });

    it('🔴 condición ① · la MISMA prosa fuera del espejo ⇒ rojo', () => {
      const r = auditar({ 'src/config/x.json': json(CLAVE, PROSA) });
      expect(r.salida).toContain('clave entre comillas');
      expect(r.status).toBe(1);
    });

    it('🔴 condición ① · una ruta que sólo CONTIENE «contract-mirror» no es el espejo', () => {
      const r = auditar({ 'src/contract-mirror/x.json': json(CLAVE, PROSA) });
      expect(r.status).toBe(1);
    });

    it('🔴 un encabezado falsificado dentro del contenido no mueve la línea al espejo', () => {
      // Una línea agregada `++ b/contract-mirror/…` aparece en el diff como
      // `+++ b/contract-mirror/…`. Por eso la ruta la decide git por pathspec.
      const r = auditar({ 'src/x.json': `++ b/contract-mirror/contract/x.json\n${json(CLAVE, PROSA)}` });
      expect(r.status).toBe(1);
    });

    it('la excepción cubre también la familia en español, con las mismas dos condiciones', () => {
      expect(auditar({ 'contract-mirror/contract/x.json': json(CLAVE_ES, PROSA) }).status).toBe(0);
      expect(auditar({ 'contract-mirror/contract/x.json': json(CLAVE_ES, SIN_ESPACIOS) }).status).toBe(1);
      expect(auditar({ 'src/x.json': json(CLAVE_ES, PROSA) }).status).toBe(1);
    });

    it('🔴 prosa y valor sin espacios en la MISMA línea del espejo: la excepción es por coincidencia', () => {
      const linea = `{ "${CLAVE}": "${PROSA}", "${CLAVE_ES}": "${SIN_ESPACIOS}" }\n`;
      expect(auditar({ 'contract-mirror/contract/x.json': linea }).status).toBe(1);
    });

    it('las TRES líneas reales del contrato del dueño (v2.92.0) ⇒ verde', () => {
      const contrato = readFileSync(join(RAIZ, 'contract-mirror', 'contract', 'social-auth-v1.json'), 'utf8');
      const reales = contrato.split('\n').filter((l) => (
        l.includes(['"invitation_tok', 'en": "opcional.'].join(''))
        || l.includes(['"pass', 'word": "la contraseña actual'].join(''))
        || l.includes(['"creden', 'cial": "una verificación'].join(''))));
      expect(reales, 'no se encontraron las tres notas del dueño en el espejo').toHaveLength(3);
      const r = auditar({ 'contract-mirror/contract/social-auth-v1.json': `${reales.join('\n')}\n` });
      expect(r.salida).toContain('cero valores con forma de secreto');
      expect(r.status).toBe(0);
      // Control positivo: las mismas tres líneas FUERA del espejo sí se marcan.
      expect(auditar({ 'docs/notas.json': `${reales.join('\n')}\n` }).status).toBe(1);
    });
  });

  // 🔴 ESTE ES EL HUECO QUE LA SUITE NO VEÍA, y costó un rojo real: 15/15 en
  // verde con fixtures sintéticos mientras `auditar-secretos.sh origin/main`
  // salía 1. **Los fixtures ejercitaban el patrón; nadie ejercitaba el
  // documento.** El CHANGELOG que describe este mismo arreglo citaba el
  // ejemplo que NO hay que eximir, y el gate lo marcaba: el instrumento se
  // trabó con el texto que lo describe.
  //
  // La lista se DERIVA de git en vez de escribirse a mano: un archivo nuevo
  // queda cubierto sin que nadie se acuerde de agregarlo acá. Se excluye
  // `contract-mirror/` porque es del dueño del contrato y este repo no puede
  // editarlo — una guarda que se pone roja sobre algo que no podés tocar no
  // es una guarda, es un bloqueo.
  //
  // AF-HIGIENE-ALTA · punto 2 (2026-09-27). Hasta 0.199.0 era UN solo test que
  // auditaba todo junto: 22 documentos, 1,07 MB (el 77 % es el CHANGELOG), 2,5 s
  // locales y 4,38 s en el CI contra el límite de 5 s de vitest, y crecía con
  // cada entrada. Los tres patrones de asignación con `-i` son 1,8 s de esos
  // 2,5, y son lineales en el tamaño. **El universo NO cambia**: los mismos
  // documentos y los mismos bytes, pasados por el MISMO script, que no se toca.
  // Lo que cambia es que se parten en tramos de a lo sumo 128 KiB cortados por
  // LÍNEA, uno por test. El script decide línea por línea (cada patrón, la
  // partición espejo/resto y el archivo prohibido por nombre), así que la unión de los
  // tramos audita exactamente lo mismo que el todo. El tiempo de cada test
  // queda acotado por el tramo, no por el CHANGELOG: lo que crece es la
  // CANTIDAD de tramos. Que los tramos reconstruyan cada documento byte a byte
  // se prueba abajo, y un control positivo prueba que el armado puede ponerse
  // rojo.
  describe('la documentación REAL del repo, en tramos acotados', () => {
    const TRAMO_MAX_BYTES = 128 * 1024;

    interface Parte {
      readonly documento: string;
      readonly desde: number;
      readonly hasta: number;
      readonly texto: string;
    }

    function documentosAuditables(): string[] {
      const listado = spawnSync(
        'git',
        ['ls-files', '--', '*.md', ':(exclude)contract-mirror/*'],
        { cwd: RAIZ, env: entornoGit, encoding: 'utf8' },
      );
      return listado.status === 0 ? listado.stdout.split('\n').filter(Boolean) : [];
    }

    /**
     * Cada documento se corta por línea en partes de a lo sumo `max` bytes (una
     * sola línea más larga que `max` queda sola, entera). Las partes chicas se
     * juntan en el mismo tramo, sin repetir documento: en el repo temporal la
     * ruta de cada documento es una sola.
     */
    function tramosDe(documentos: readonly string[], max: number): Parte[][] {
      const tramos: Parte[][] = [];
      let actual: Parte[] = [];
      let bytes = 0;
      const cerrar = () => {
        if (actual.length > 0) tramos.push(actual);
        actual = [];
        bytes = 0;
      };
      for (const documento of documentos) {
        const lineas = readFileSync(join(RAIZ, documento), 'utf8').split(/(?<=\n)/);
        let i = 0;
        while (i < lineas.length) {
          const desde = i;
          let texto = '';
          let tamano = 0;
          while (i < lineas.length) {
            const linea = lineas[i]!;
            const b = Buffer.byteLength(linea);
            if (texto.length > 0 && tamano + b > max) break;
            texto += linea;
            tamano += b;
            i += 1;
          }
          if (bytes + tamano > max || actual.some((p) => p.documento === documento)) cerrar();
          actual.push({ documento, desde: desde + 1, hasta: i, texto });
          bytes += tamano;
        }
      }
      cerrar();
      return tramos;
    }

    function auditarTramo(tramo: readonly Parte[]) {
      const { dir, base } = repoConArchivos(Object.fromEntries(tramo.map((p) => [p.documento, p.texto])));
      return spawnSync('bash', ['scripts/auditar-secretos.sh', base], { cwd: dir, env: entornoGit, encoding: 'utf8' });
    }

    const DOCUMENTOS = documentosAuditables();
    const TRAMOS = tramosDe(DOCUMENTOS, TRAMO_MAX_BYTES);

    it('el universo: todos los .md versionados fuera de contract-mirror/, y los tramos los reconstruyen byte a byte', () => {
      expect(DOCUMENTOS.length, 'no se encontró documentación que auditar').toBeGreaterThan(0);
      expect(DOCUMENTOS).toContain('CHANGELOG.md');
      const reconstruido = new Map<string, string>();
      for (const tramo of TRAMOS) {
        const tamano = tramo.reduce((n, p) => n + Buffer.byteLength(p.texto), 0);
        const unaLinea = tramo.length === 1 && tramo[0]!.desde === tramo[0]!.hasta;
        expect(tamano <= TRAMO_MAX_BYTES || unaLinea, `tramo de ${tamano} bytes`).toBe(true);
        expect(new Set(tramo.map((p) => p.documento)).size).toBe(tramo.length);
        for (const p of tramo) reconstruido.set(p.documento, (reconstruido.get(p.documento) ?? '') + p.texto);
      }
      expect([...reconstruido.keys()].sort()).toEqual([...DOCUMENTOS].sort());
      for (const documento of DOCUMENTOS) {
        expect(reconstruido.get(documento) === readFileSync(join(RAIZ, documento), 'utf8'), documento).toBe(true);
      }
    });

    it('control positivo: el mismo armado, con una línea con forma de secreto agregada, se pone rojo', () => {
      // Se arma en runtime, como los demás, para que este archivo no lo contenga.
      const secretoFalso = ['sk', 'live', 'A'.repeat(24)].join('_');
      const [primera, ...resto] = TRAMOS[0]!;
      const result = auditarTramo([{ ...primera!, texto: `${primera!.texto}\nclave: ${secretoFalso}\n` }, ...resto]);
      expect(`${result.stdout}${result.stderr}`).toContain('VALOR con forma de secreto');
      expect(result.status).toBe(1);
    });

    it.each(TRAMOS.map((tramo, i) => [
      `${i + 1}/${TRAMOS.length}`,
      tramo.map((p) => `${p.documento}:${p.desde}-${p.hasta}`).join(' '),
      tramo,
    ] as const))('tramo %s (%s) corre limpio', (_n, _desc, tramo) => {
      const result = auditarTramo(tramo);
      expect(
        result.status,
        `la documentación real dispara el gate:\n${result.stdout}${result.stderr}`,
      ).toBe(0);
    });
  });

  it('detecta una adición aunque un commit posterior la borre', () => {
    const marcador = ['sk', 'live', 'A'.repeat(24)].join('_');
    const { dir, base } = repoConCambio(marcador);
    git(dir, 'rm', '--', 'src/probe.tsx');
    git(dir, 'commit', '-qm', 'retiro');
    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], { cwd: dir, env: entornoGit, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain('VALOR con forma de secreto');
    expect(result.stderr).not.toContain(marcador);
  });

  it('detecta un valor en el cuerpo de un commit vacío', () => {
    const marcador = ['sk', 'live', 'A'.repeat(24)].join('_');
    const { dir, base } = repoConArchivos({ 'README.md': 'cambio limpio\n' });
    git(dir, 'commit', '--allow-empty', '-qm', 'asunto limpio', '-m', marcador);
    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], { cwd: dir, env: entornoGit, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain('VALOR con forma de secreto');
    expect(result.stderr).not.toContain(marcador);
  });

  it.each(['ruta', 'mensaje'])('detecta el nombre prohibido en minúsculas en %s', lugar => {
    const nombre = ['secretos', 'demo', 'railway'].join('_');
    const { dir, base } = repoConArchivos({
      [lugar === 'ruta' ? `docs/${nombre}.env` : 'README.md']: 'marcador sintético\n',
    });
    let env = entornoGit;
    if (lugar === 'mensaje') {
      git(dir, 'commit', '--allow-empty', '-qm', nombre);
    } else {
      // El nombre protegido debe cortar antes de pedirle a Git un parche.
      const bin = join(dir, 'bin');
      mkdirSync(bin);
      writeFileSync(join(bin, 'git'), `#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
if (args.includes('-p')) process.exit(79);
const result = spawnSync('git', args, { env: { ...process.env, PATH: ${JSON.stringify(entornoGit.PATH)} }, stdio: 'inherit' });
process.exit(result.status ?? 78);
`, { mode: 0o755 });
      env = { ...entornoGit, PATH: `${bin}:${entornoGit.PATH}` };
    }
    const result = spawnSync('bash', ['scripts/auditar-secretos.sh', base], { cwd: dir, env, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain('fuera de alcance');
  });

  it('rechaza el rango vacío y audita un cambio limpio desde el SHA base de CI', () => {
    const { dir, base } = repoConCambio('export const cantidad = 2;');
    const auditar = (desde: string) => spawnSync('bash', ['scripts/auditar-secretos.sh', desde], {
      cwd: dir, env: entornoGit, encoding: 'utf8',
    });

    const vacio = auditar(git(dir, 'rev-parse', 'HEAD'));
    expect(vacio.status).toBe(2);
    expect(vacio.stderr).toContain('Rango vacío');

    expect(git(dir, 'rev-list', '--count', base + '..HEAD')).toBe('1');
    const cambio = auditar(base);
    expect(cambio.status, cambio.stderr).toBe(0);
    expect(cambio.stdout).toMatch(/[1-9]\d* líneas del diff y mensajes auditados, cero valores con forma de secreto/);
  });

  it('CI entrega una base alcanzable y no vacía tanto en push como en PR', () => {
    const ci = readFileSync(join(RAIZ, '.github', 'workflows', 'ci.yml'), 'utf8');
    expect(ci).toContain('fetch-depth: 0');
    expect(ci).toContain("github.event.pull_request.base.sha || github.event.before || 'HEAD^'");
    expect(ci).toContain('bash scripts/auditar-secretos.sh');
  });
});
