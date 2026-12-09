<script setup>
import { computed } from 'vue';

const props = defineProps({
  nomor: { type: String, required: true },
  label: { type: String, default: '' },
  pesan: { type: String, default: '' },
});

// Nomor format internasional tanpa simbol: 0812… → 62812….
// Langsung ke api.whatsapp.com (bukan wa.me): pengalihan wa.me merusak emoji di pesan menjadi "?".
const href = computed(() => {
  const params = new URLSearchParams({ phone: props.nomor.replace(/\D/g, '').replace(/^0/, '62') });
  if (props.pesan) params.set('text', props.pesan);
  return `https://api.whatsapp.com/send?${params}`;
});
</script>

<template>
  <a :href="href" target="_blank" rel="noopener" class="wa-float" :aria-label="label || 'Chat WhatsApp'">
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      <path
        fill="currentColor"
        d="M16.04 3C9.03 3 3.33 8.7 3.33 15.71c0 2.24.59 4.43 1.7 6.36L3.2 28.8l6.9-1.8a12.7 12.7 0 0 0 5.93 1.5h.01c7.01 0 12.71-5.7 12.71-12.71 0-3.4-1.32-6.59-3.72-8.99A12.63 12.63 0 0 0 16.04 3Zm0 23.36h-.01a10.6 10.6 0 0 1-5.4-1.48l-.39-.23-4.1 1.07 1.1-4-.25-.41a10.54 10.54 0 0 1-1.62-5.6c0-5.84 4.75-10.6 10.6-10.6 2.83 0 5.49 1.1 7.49 3.11a10.52 10.52 0 0 1 3.1 7.5c0 5.84-4.76 10.6-10.6 10.6Zm5.81-7.94c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.72.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.34-.49-2.55-1.57-.94-.84-1.58-1.88-1.76-2.2-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.11 1.09-1.11 2.65s1.14 3.08 1.3 3.29c.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.67.76.24 1.45.21 2 .13.61-.09 1.88-.77 2.14-1.51.27-.74.27-1.38.19-1.51-.08-.13-.29-.21-.61-.37Z"
      />
    </svg>
    <span v-if="label" class="wa-float__label">{{ label }}</span>
  </a>
</template>

<style scoped>
.wa-float {
  position: fixed; right: 24px; bottom: 24px; z-index: 50;
  display: inline-flex; align-items: center; gap: 10px; height: 56px; padding: 0 20px 0 14px;
  border-radius: 999px; background: #25d366; color: #fff; font-weight: 700; font-size: 15px;
  box-shadow: 0 8px 24px rgba(37, 211, 102, 0.4), 0 2px 6px rgba(15, 23, 42, 0.15);
  transition: transform 0.15s, box-shadow 0.15s;
}
.wa-float:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(37, 211, 102, 0.5), 0 2px 6px rgba(15, 23, 42, 0.15); }
.wa-float:focus-visible { outline: 3px solid #128c7e; outline-offset: 3px; }
@media (max-width: 600px) {
  .wa-float { right: 16px; bottom: 16px; width: 56px; padding: 0; justify-content: center; }
  .wa-float__label { display: none; }
}
@media print { .wa-float { display: none; } }
</style>
