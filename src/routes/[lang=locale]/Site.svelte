<script lang="ts" module>
  import { createContext, type Snippet } from 'svelte';
  export const [getTheme, setTheme] = createContext<{ dark: boolean }>();
</script>

<script lang="ts">
  import { version } from '../../../package.json';
  import { ui } from '../../lib/i18n.ts';
  import Icon from '../../lib/Icon.svelte';

  let { section, fragment, method, actions, children, credits, original }: {
    section: 'fx' | 'capital' | 'liquidity'; fragment: string | undefined; method: () => void;
    actions?: Snippet; children: Snippet; credits: Snippet; original?: string;
  } = $props();
  const theme = getTheme();
  const { lang, t } = $derived(ui());
  const meta = $derived(section === 'fx' ? t : t[section]);
  const datasets = { fx: 'MF11', capital: 'TIC', liquidity: 'CMT' };
  const release = `v${version}`;
  const other = $derived(lang === 'es' ? 'en' : 'es');
  const languageName = $derived(other === 'en' ? 'English' : 'Español');
</script>

<svelte:head>
  <title>{meta.heading} | MundiFlux</title>
  <link rel="canonical" href="/{lang}/{section}/" />
  <link rel="alternate" hreflang="es" href="/es/{section}/" />
  <link rel="alternate" hreflang="en" href="/en/{section}/" />
  <link rel="icon" type="image/svg+xml" href="/mundiflux.svg" />
  <meta name="description" content={meta.description} />
</svelte:head>

<header>
  <div class="wrap topbar">
    <a class="brand" href="/{lang}/fx/" aria-label={t.home}>
      <img src="/mundiflux.svg" width="48" height="42" alt="MundiFlux" />
      <span aria-hidden="true">MundiFlux</span>
    </a>
    <nav aria-label={t.navigation}>
      <a href="/{lang}/fx/" aria-current={section === 'fx' ? 'page' : undefined}>{t.currencies}</a>
      <a href="/{lang}/capital/" aria-current={section === 'capital' ? 'page' : undefined}>Capital</a>
      <a href="/{lang}/liquidity/" aria-current={section === 'liquidity' ? 'page' : undefined}>{t.liquidity.tab}</a>
      <button onclick={method} aria-label={t.method}><Icon name="book" /><span>{t.method}</span></button>
    </nav>
    <div class="actions">
      <a class="language" lang={other} hreflang={other} aria-disabled={fragment === undefined}
        href={fragment === undefined ? undefined : `/${other}/${section}/${fragment}`}
        aria-label={languageName}>{other.toUpperCase()}</a>
      <noscript>
        <a class="language" lang={other} hreflang={other} href="/{other}/{section}/"
          aria-label={languageName}>{other.toUpperCase()}</a>
      </noscript>
      <button class="theme" onclick={() => theme.dark = !theme.dark} aria-pressed={theme.dark} aria-label={t.theme}>
        <Icon name={theme.dark ? 'sun' : 'moon'} size={20} />
      </button>
      {@render actions?.()}
    </div>
  </div>
</header>
{@render children()}
{#snippet versionLabel(detail: string)}
  <span>MundiFlux <span class="version">{release}</span> · {detail}</span>
{/snippet}

<footer class="wrap">
  <!-- Keep the complete release string in the prerendered HTML for the delivery check. -->
  <button onclick={method} aria-label="MundiFlux {release} · {datasets[section]}">
    {@render versionLabel(datasets[section])} <Icon name="info" size={15} />
  </button>
  {#if original}
    <noscript><a href={original} download="eurofxref-hist.zip">{@render versionLabel(t.download)}</a></noscript>
  {:else}
    <noscript>{@render versionLabel(datasets[section])}</noscript>
  {/if}
  <details>
    <summary>{t.about}</summary>
    {@render credits()}
    <p><a href="/licencia.txt" rel="external">MIT · MundiFlux</a> · <a href="/avisos-terceros.txt">{t.licenses}</a></p>
  </details>
  <a class="designer" href="https://aivm23.com/">
    {t.designedBy}
    <img src={theme.dark ? '/aivm23-logo.svg' : '/aivm23-logo-fondo-claro.svg'} alt="aivm23" width="110" height="22" />
  </a>
</footer>

<style>
  .version { white-space: nowrap; }
</style>
