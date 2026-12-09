<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { Check, ChevronDown, Plus, X } from '@lucide/vue';

/**
 * Pilihan dengan pencarian ala Select2: ketik untuk menyaring daftar, pilih dengan klik atau
 * panah + Enter. Bila `allowCustom`, teks yang tidak ada di daftar tetap bisa dipakai.
 */
const model = defineModel({ type: String, default: '' });
const props = defineProps({
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: 'Pilih atau ketik…' },
  invalid: Boolean,
  allowCustom: { type: Boolean, default: true },
});

const uid = `cb-${Math.random().toString(36).slice(2, 9)}`;
const root = ref(null);
const input = ref(null);
const list = ref(null);
const open = ref(false);
const query = ref('');
const active = ref(-1);
const pos = ref({});

const norm = (s) => String(s ?? '').trim().toLowerCase();

// Saat dibuka tanpa mengetik, tampilkan semua pilihan; saat mengetik, saring.
const typing = ref(false);
const filtered = computed(() => {
  const q = norm(query.value);
  const opts = [...new Set(props.options.filter(Boolean))];
  return typing.value && q ? opts.filter((o) => norm(o).includes(q)) : opts;
});
const customValue = computed(() => {
  const text = query.value.trim();
  return props.allowCustom && typing.value && text && !props.options.some((o) => norm(o) === norm(text)) ? text : '';
});
const items = computed(() => (customValue.value ? [...filtered.value, { custom: customValue.value }] : filtered.value));

watch(model, (v) => { if (!open.value) query.value = v ?? ''; }, { immediate: true });

function place() {
  const r = root.value?.getBoundingClientRect();
  if (!r) return;
  const below = window.innerHeight - r.bottom;
  const up = below < 260 && r.top > below;
  pos.value = {
    left: `${r.left}px`,
    width: `${r.width}px`,
    ...(up ? { bottom: `${window.innerHeight - r.top + 4}px` } : { top: `${r.bottom + 4}px` }),
  };
}

function show() {
  if (open.value) return;
  typing.value = false;
  open.value = true;
  place();
  active.value = Math.max(0, filtered.value.findIndex((o) => norm(o) === norm(model.value)));
  window.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);
  nextTick(scrollActive);
}

function hide(commit = true) {
  if (!open.value) return;
  open.value = false;
  window.removeEventListener('scroll', place, true);
  window.removeEventListener('resize', place);
  // Teks bebas yang diketik tanpa memilih tetap disimpan bila diizinkan.
  if (commit && props.allowCustom && typing.value) model.value = query.value.trim();
  query.value = model.value ?? '';
  typing.value = false;
}

function choose(item) {
  model.value = typeof item === 'string' ? item : item.custom;
  typing.value = false;
  hide(false);
}

function onInput() {
  typing.value = true;
  if (!open.value) { show(); typing.value = true; }
  active.value = 0;
}

function move(step) {
  if (!open.value) return show();
  if (!items.value.length) return;
  active.value = (active.value + step + items.value.length) % items.value.length;
  nextTick(scrollActive);
}

function scrollActive() {
  list.value?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
}

function onEnter(e) {
  if (!open.value) return;
  e.preventDefault();
  const item = items.value[active.value];
  if (item) choose(item);
  else hide();
}

// Esc menutup daftar saja, bukan modal tempat kolom ini berada.
function onEsc(e) {
  if (!open.value) return;
  e.stopPropagation();
  hide(false);
}

function clear() {
  model.value = '';
  query.value = '';
  input.value?.focus();
}

function onFocusOut(e) {
  // Klik di daftar (yang dipindah ke body) tidak dihitung keluar.
  if (root.value?.contains(e.relatedTarget) || list.value?.contains(e.relatedTarget)) return;
  hide();
}

function toggle() {
  if (open.value) hide();
  else { input.value?.focus(); show(); }
}

onBeforeUnmount(() => hide(false));
</script>

<template>
  <div ref="root" class="combo" :class="{ 'combo--open': open }" @focusout="onFocusOut">
    <input
      ref="input"
      v-model="query"
      class="input combo__input"
      :class="{ 'input--invalid': invalid }"
      :placeholder="placeholder"
      role="combobox"
      autocomplete="off"
      :aria-expanded="open"
      :aria-controls="uid"
      @focus="show"
      @click="show"
      @input="onInput"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter="onEnter"
      @keydown.esc="onEsc"
      @keydown.tab="hide()"
    />
    <button v-if="model" type="button" class="combo__icon combo__clear" tabindex="-1" aria-label="Kosongkan" @mousedown.prevent @click="clear">
      <X :size="15" />
    </button>
    <button type="button" class="combo__icon" tabindex="-1" aria-label="Buka pilihan" @mousedown.prevent @click="toggle">
      <ChevronDown :size="17" class="combo__chev" />
    </button>

    <Teleport to="body">
      <ul v-if="open" :id="uid" ref="list" class="combo__list" role="listbox" :style="pos" tabindex="-1" @mousedown.prevent>
        <li
          v-for="(item, i) in items"
          :key="typeof item === 'string' ? item : `custom-${item.custom}`"
          role="option"
          class="combo__opt"
          :class="{ 'combo__opt--custom': typeof item !== 'string' }"
          :data-active="i === active"
          :aria-selected="typeof item === 'string' && item === model"
          @mouseenter="active = i"
          @click="choose(item)"
        >
          <template v-if="typeof item === 'string'">
            <span>{{ item }}</span>
            <Check v-if="item === model" :size="15" class="combo__tick" />
          </template>
          <template v-else>
            <Plus :size="15" /><span>Gunakan “{{ item.custom }}”</span>
          </template>
        </li>
        <li v-if="!items.length" class="combo__empty">Tidak ada pilihan yang cocok</li>
      </ul>
    </Teleport>
  </div>
</template>

<style scoped>
.combo { position: relative; }
.combo__input { padding-right: 68px; cursor: text; }
.combo__icon {
  position: absolute; top: 50%; right: 8px; transform: translateY(-50%);
  display: grid; place-items: center; width: 28px; height: 28px;
  border: 0; border-radius: 6px; background: none; color: var(--muted); cursor: pointer;
}
.combo__icon:hover { background: var(--surface-muted); color: var(--text); }
.combo__clear { right: 38px; }
.combo__chev { transition: transform 0.15s; }
.combo--open .combo__chev { transform: rotate(180deg); }
</style>

<style>
/* Daftar dipindah ke <body> agar tidak terpotong oleh modal yang bisa di-scroll. */
.combo__list {
  position: fixed; z-index: 1000; margin: 0; padding: 6px; list-style: none;
  max-height: 280px; overflow-y: auto;
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  box-shadow: var(--shadow-lg); font-size: 14px;
}
.combo__opt {
  display: flex; align-items: center; gap: 8px; justify-content: space-between;
  padding: 9px 12px; border-radius: 8px; cursor: pointer; color: var(--text);
}
.combo__opt[data-active='true'] { background: var(--primary-soft); }
.combo__opt[aria-selected='true'] { font-weight: 600; color: var(--primary); }
.combo__opt--custom { justify-content: flex-start; color: var(--primary); border-top: 1px solid var(--border); margin-top: 4px; }
.combo__tick { color: var(--primary); flex-shrink: 0; }
.combo__empty { padding: 10px 12px; color: var(--subtle); }
</style>
