<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import Icon from '../../lib/Icon.svelte';

  let { icon, category, question, context, action, onclick, label }: {
    icon: ComponentProps<typeof Icon>['name'];
    category: string; question: string; context: string; action: string; onclick: () => void; label?: string;
  } = $props();
  const id = $props.id();
  const questionId = `${id}-question`, contextId = `${id}-context`;
</script>

<button aria-haspopup="dialog" aria-label={label}
  aria-describedby={label ? `${questionId} ${contextId}` : undefined} {onclick}>
  <span class="category"><Icon name={icon} />{category}</span>
  <b id={label ? questionId : undefined}>{question}</b>
  <span id={label ? contextId : undefined}>{context}</span>
  <span class="action">{action} <Icon name="next" size={15} /></span>
</button>
