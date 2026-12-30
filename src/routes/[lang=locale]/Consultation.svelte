<script lang="ts">
  import type { Component, ComponentProps } from 'svelte';
  import { ui } from '../../lib/i18n.ts';
  import ReadingDialog from './fx/ReadingDialog.svelte';
  import QuestionCard from './QuestionCard.svelte';
  import QuestionCatalog from './QuestionCatalog.svelte';

  type Question = {
    icon: ComponentProps<typeof QuestionCard>['icon']; title: string; question: string; context: string;
    load: () => Promise<{ default: Component }>;
  };
  let { questions }: { questions: Question[] } = $props();
  const { lang } = $derived(ui());
  let reading = $state<{ index: number; content: ReturnType<Question['load']> }>();
</script>

<QuestionCatalog>
  {#each questions as { icon, title, question, context, load }, index}
    <QuestionCard {icon} category={title} label={title} {question} {context}
      action={lang === 'es' ? 'Ver datos' : 'View data'} onclick={() => reading = { index, content: load() }} />
  {/each}
</QuestionCatalog>
<!-- A new question can open before the previous dialog dispatches its close event. -->
{#key reading}
  {#if reading}
    <ReadingDialog title={questions[reading.index].title} onclose={() => reading = undefined}>
      {#await reading.content}
        <p role="status">{lang === 'es' ? 'Cargando la consulta…' : 'Loading data…'}</p>
      {:then { default: Content }}
        <Content />
      {:catch}
        <p role="alert">{lang === 'es' ? 'No se pudo cargar la consulta.' : 'Could not load the data.'}</p>
      {/await}
    </ReadingDialog>
  {/if}
{/key}
