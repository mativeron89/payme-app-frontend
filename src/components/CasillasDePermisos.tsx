import { useIdioma } from '../i18n/idioma';
import { PATH_TERMINOS } from '../public/publicRoute';

export function CasillaLegal({ marcada, ocupada, cambiar }: {
  marcada: boolean; ocupada: boolean; cambiar: (valor: boolean) => void;
}) {
  const { t, idioma } = useIdioma();
  return (
    <label className="casilla-legal casilla-unica">
      <input type="checkbox" checked={marcada} disabled={ocupada} onChange={e => cambiar(e.target.checked)} />
      <span>{t('Acepto los')}{' '}
        <a href={idioma === 'en' ? PATH_TERMINOS + '#en' : PATH_TERMINOS} target="_blank" rel="noreferrer">
          {t('términos y condiciones')}
        </a>
      </span>
    </label>
  );
}
