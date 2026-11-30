<script setup>
import { onMounted, reactive, ref } from 'vue';
import { GalleryHorizontal, Pencil, Plus, Search, Trash2 } from '@lucide/vue';
import BaseModal from '@/components/BaseModal.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import DataPager from '@/components/DataPager.vue';
import ImageUpload from '@/components/ImageUpload.vue';
import { slidersApi } from '@/services/cms';
import { assetUrl, errorMessage, fieldErrors } from '@/services/api';
import { useCrudList } from '@/composables/useCrudList';
import { useToast } from '@/composables/useToast';

const toast = useToast();
const { rows, meta, loading, filters, load, goTo, remove } = useCrudList(slidersApi, { active: '' });

const linkPresets = ['#kegiatan', '#fasilitas', '#pengumuman', '#kas', '#layanan', '#kontak', '/cms/surat-saya'];

const editing = ref(null);
const deleting = ref(null);
const saving = ref(false);
const errors = ref({});
const form = reactive({});

function open(item = {}) {
  Object.assign(form, {
    judul: '', keterangan: '', gambar: '', tautan: '', teks_tombol: '', urutan: meta.value.total + 1, is_active: true,
    ...item,
  });
  errors.value = {};
  editing.value = item;
}

async function save() {
  saving.value = true;
  errors.value = {};
  try {
    const { id, created_at, updated_at, ...payload } = form;
    const res = editing.value.id ? await slidersApi.update(editing.value.id, payload) : await slidersApi.create(payload);
    toast.success(res.message);
    editing.value = null;
    load();
  } catch (err) {
    errors.value = fieldErrors(err);
    toast.error(errorMessage(err));
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="cms-toolbar">
      <div class="cms-toolbar__title">
        <div class="cms-icon"><GalleryHorizontal :size="20" /></div>
        <div>
          <h2>Slider Beranda</h2>
          <p>Slide aktif tampil berurutan di atas kotak sambutan beranda publik.</p>
        </div>
      </div>
      <button class="btn btn--primary" @click="open()"><Plus :size="18" /> Tambah Slide</button>
    </div>

    <div class="cms-filters">
      <div class="cms-search">
        <Search :size="18" />
        <input v-model="filters.search" class="input" placeholder="Cari judul atau keterangan…" />
      </div>
      <select v-model="filters.active" class="input">
        <option value="">Semua status</option>
        <option value="1">Aktif</option>
        <option value="0">Nonaktif</option>
      </select>
    </div>

    <div class="cms-table-wrap">
      <table class="cms-table">
        <thead>
          <tr><th>Urutan</th><th>Gambar</th><th>Judul &amp; Keterangan</th><th>Tautan</th><th>Status</th><th class="right">Aksi</th></tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="6" class="empty">Memuat data…</td></tr>
          <tr v-else-if="!rows.length"><td colspan="6" class="empty">Belum ada slide. Beranda tampil tanpa slider.</td></tr>
          <template v-else>
            <tr v-for="s in rows" :key="s.id">
              <td>{{ s.urutan }}</td>
              <td><img :src="assetUrl(s.gambar)" alt="" class="thumb" /></td>
              <td><strong>{{ s.judul || '(tanpa judul)' }}</strong><small>{{ s.keterangan }}</small></td>
              <td>
                <template v-if="s.tautan">{{ s.teks_tombol || 'Selengkapnya' }}<small>{{ s.tautan }}</small></template>
                <template v-else>—</template>
              </td>
              <td><span class="badge" :class="s.is_active ? 'badge--green' : 'badge--gray'">{{ s.is_active ? 'Aktif' : 'Nonaktif' }}</span></td>
              <td class="right">
                <div class="cms-actions">
                  <button class="btn btn--icon btn--ghost" title="Ubah" @click="open(s)"><Pencil :size="15" /></button>
                  <button class="btn btn--icon btn--ghost is-danger" title="Hapus" @click="deleting = s"><Trash2 :size="15" /></button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <DataPager v-model:limit="filters.limit" :meta="meta" @go="goTo" />
  </div>

  <BaseModal v-if="editing" :title="editing.id ? 'Ubah Slide' : 'Tambah Slide'" width="720px" @close="editing = null">
    <form id="slider-form" class="form-grid" novalidate @submit.prevent="save">
      <div class="field span-2">
        <label class="field__label">Gambar Slide *</label>
        <ImageUpload v-model="form.gambar" ratio="16 / 5" class="banner" />
        <span class="field__hint">Disarankan gambar mendatar minimal 1600 × 500 piksel.</span>
        <span v-if="errors.gambar" class="field__error">{{ errors.gambar }}</span>
      </div>
      <div class="field span-2">
        <label class="field__label">Judul</label>
        <input v-model="form.judul" class="input" maxlength="120" placeholder="Kosongkan bila slide hanya berisi gambar" />
      </div>
      <div class="field span-2">
        <label class="field__label">Keterangan</label>
        <input v-model="form.keterangan" class="input" maxlength="255" />
      </div>
      <div class="field">
        <label class="field__label">Tautan Tombol</label>
        <input v-model="form.tautan" class="input" list="slider-links" placeholder="#kegiatan atau https://…" :class="{ 'input--invalid': errors.tautan }" />
        <datalist id="slider-links"><option v-for="l in linkPresets" :key="l" :value="l" /></datalist>
        <span v-if="errors.tautan" class="field__error">{{ errors.tautan }}</span>
      </div>
      <div class="field">
        <label class="field__label">Teks Tombol</label>
        <input v-model="form.teks_tombol" class="input" maxlength="40" placeholder="Selengkapnya" />
      </div>
      <div class="field">
        <label class="field__label">Nomor Urut</label>
        <input v-model.number="form.urutan" type="number" class="input" />
      </div>
      <label class="check"><input v-model="form.is_active" type="checkbox" /> Tampilkan di beranda</label>
    </form>
    <template #footer>
      <button class="btn btn--ghost" @click="editing = null">Batal</button>
      <button class="btn btn--primary" type="submit" form="slider-form" :disabled="saving"><span v-if="saving" class="spinner" /> Simpan</button>
    </template>
  </BaseModal>

  <ConfirmDialog v-if="deleting" title="Hapus Slide" :action="() => remove(deleting.id)" @close="deleting = null">
    Slide <strong>{{ deleting.judul || '(tanpa judul)' }}</strong> akan dihapus permanen.
  </ConfirmDialog>
</template>

<style scoped>
.thumb { width: 128px; height: 40px; border-radius: 6px; object-fit: cover; display: block; background: var(--surface-muted); }
.banner :deep(.upload__preview) { max-width: 100%; }
</style>
