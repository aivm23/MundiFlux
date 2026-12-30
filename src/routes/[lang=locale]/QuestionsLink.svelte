<script lang="ts">
  import { ui } from '../../lib/i18n.ts';
  import Icon from '../../lib/Icon.svelte';

  const { t } = $derived(ui());

  function showQuestions() {
    const heading = document.getElementById('questions');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView();
  }
</script>

<button class="jump" onclick={showQuestions}>{t.questions} <Icon name="down" size={15} /></button>
