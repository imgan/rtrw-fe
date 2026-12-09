<script setup>
import { onBeforeUnmount, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { KeyRound, LockKeyhole, MessageCircle, ShieldAlert } from '@lucide/vue';
import { useAuthStore } from '@/stores/auth';
import api, { errorMessage, fieldErrors } from '@/services/api';
import { useToast } from '@/composables/useToast';

const auth = useAuthStore();
const router = useRouter();
const toast = useToast();

const FORMS = {
  pin: {
    title: 'Ganti PIN Warga',
    desc: 'Dipakai untuk masuk lewat tab Warga Lingkungan dengan NIK / No. WhatsApp.',
    icon: KeyRound,
    current: 'current_pin',
    next: 'new_pin',
    label: 'PIN',
    hint: '6 digit angka. Jangan memakai tanggal lahir, bagian NIK / No. WA, atau angka berurutan.',
  },
  password: {
    title: 'Ganti Password Pengurus',
    desc: 'Dipakai untuk masuk lewat tab Pengurus RT / RW dengan username.',
    icon: LockKeyhole,
    current: 'current_password',
    next: 'new_password',
    label: 'Password',
    hint: 'Minimal 8 karakter. Jangan memakai NIK, No. WA, username, atau password umum.',
  },
};

const forms = { pin: reactive({ current: '', next: '', confirm: '' }), password: reactive({ current: '', next: '', confirm: '' }) };
const errors = reactive({ pin: {}, password: {} });
const saving = ref('');

const kinds = () => (auth.user?.has_password ? ['pin', 'password'] : ['pin']);
const isPin = (kind) => kind === 'pin';

function onDigits(form, key, e) {
  form[key] = e.target.value.replace(/\D/g, '').slice(0, 6);
  e.target.value = form[key];
}

/* ---------- Ganti No. WhatsApp (OTP) ---------- */
const isStaffPortal = () => auth.user?.portal === 'pengurus';
const phone = reactive({ step: 'form', no_wa: '', secret: '', otp: '', sentTo: '', errors: {}, busy: false, resendIn: 0 });
let resendTimer;

function startResendTimer(seconds) {
  clearInterval(resendTimer);
  phone.resendIn = seconds;
  resendTimer = setInterval(() => {
    phone.resendIn -= 1;
    if (phone.resendIn <= 0) clearInterval(resendTimer);
  }, 1000);
}
onBeforeUnmount(() => clearInterval(resendTimer));

function onPhoneInput(e) {
  phone.no_wa = e.target.value.replace(/\D/g, '').slice(0, 15);
  e.target.value = phone.no_wa;
}

async function requestOtp() {
  phone.errors = {};
  phone.busy = true;
  try {
    const secretKey = isStaffPortal() ? 'current_password' : 'current_pin';
    const { data } = await api.post('/auth/change-phone/request', { no_wa: phone.no_wa, [secretKey]: phone.secret });
    phone.sentTo = data.no_wa;
    phone.step = 'otp';
    phone.otp = '';
    startResendTimer(data.resend_in);
    toast.success(data.message);
  } catch (err) {
    const fe = fieldErrors(err);
    phone.errors = { no_wa: fe.no_wa, secret: fe.current_pin || fe.current_password };
    toast.error(errorMessage(err));
  } finally {
    phone.busy = false;
  }
}

async function verifyOtp() {
  phone.errors = {};
  phone.busy = true;
  try {
    const { data } = await api.post('/auth/change-phone/verify', { otp: phone.otp });
    await auth.fetchMe();
    toast.success(data.message);
    cancelPhone();
  } catch (err) {
    phone.errors = { otp: fieldErrors(err).otp || errorMessage(err) };
    toast.error(errorMessage(err));
  } finally {
    phone.busy = false;
  }
}

function cancelPhone() {
  clearInterval(resendTimer);
  Object.assign(phone, { step: 'form', no_wa: '', secret: '', otp: '', sentTo: '', errors: {}, resendIn: 0 });
}

async function submit(kind) {
  const meta = FORMS[kind];
  const form = forms[kind];
  errors[kind] = {};
  if (form.next !== form.confirm) {
    errors[kind] = { confirm: `Konfirmasi ${meta.label} tidak sama` };
    return;
  }
  const wasForced = auth.mustChange === kind;
  saving.value = kind;
  try {
    const res = await auth.changeCredential(kind, { [meta.current]: form.current, [meta.next]: form.next });
    toast.success(`${res.message}. Sesi di perangkat lain telah dikeluarkan.`);
    Object.assign(form, { current: '', next: '', confirm: '' });
    if (wasForced && !auth.mustChange) router.replace({ name: 'dashboard' });
  } catch (err) {
    const fe = fieldErrors(err);
    errors[kind] = { current: fe[meta.current], next: fe[meta.next] };
    toast.error(errorMessage(err));
  } finally {
    saving.value = '';
  }
}
</script>

<template>
  <div v-if="auth.mustChange" class="alert">
    <ShieldAlert :size="22" />
    <div>
      <strong>{{ auth.mustChange === 'pin' ? 'PIN' : 'Password' }} Anda bersifat sementara</strong>
      <p>Demi keamanan akun, ganti dulu {{ auth.mustChange === 'pin' ? 'PIN' : 'password' }} Anda sebelum memakai menu lain.</p>
    </div>
  </div>

  <div class="grid">
    <form
      v-for="kind in kinds()"
      :key="kind"
      class="card panel"
      :class="{ 'panel--focus': auth.mustChange === kind }"
      novalidate
      @submit.prevent="submit(kind)"
    >
      <div class="panel__head">
        <div class="cms-icon"><component :is="FORMS[kind].icon" :size="20" /></div>
        <div>
          <h2>{{ FORMS[kind].title }}</h2>
          <p>{{ FORMS[kind].desc }}</p>
        </div>
      </div>

      <div class="field">
        <label class="field__label">{{ FORMS[kind].label }} Saat Ini</label>
        <input
          v-if="isPin(kind)"
          :value="forms[kind].current"
          type="password"
          inputmode="numeric"
          maxlength="6"
          autocomplete="current-password"
          class="input"
          :class="{ 'input--invalid': errors[kind].current }"
          @input="onDigits(forms[kind], 'current', $event)"
        />
        <input v-else v-model="forms[kind].current" type="password" autocomplete="current-password" class="input" :class="{ 'input--invalid': errors[kind].current }" />
        <span v-if="errors[kind].current" class="field__error">{{ errors[kind].current }}</span>
      </div>
      <div class="field">
        <label class="field__label">{{ FORMS[kind].label }} Baru</label>
        <input
          v-if="isPin(kind)"
          :value="forms[kind].next"
          type="password"
          inputmode="numeric"
          maxlength="6"
          autocomplete="new-password"
          class="input"
          :class="{ 'input--invalid': errors[kind].next }"
          @input="onDigits(forms[kind], 'next', $event)"
        />
        <input v-else v-model="forms[kind].next" type="password" autocomplete="new-password" class="input" :class="{ 'input--invalid': errors[kind].next }" />
        <span v-if="errors[kind].next" class="field__error">{{ errors[kind].next }}</span>
        <span v-else class="field__hint">{{ FORMS[kind].hint }}</span>
      </div>
      <div class="field">
        <label class="field__label">Ulangi {{ FORMS[kind].label }} Baru</label>
        <input
          v-if="isPin(kind)"
          :value="forms[kind].confirm"
          type="password"
          inputmode="numeric"
          maxlength="6"
          autocomplete="new-password"
          class="input"
          :class="{ 'input--invalid': errors[kind].confirm }"
          @input="onDigits(forms[kind], 'confirm', $event)"
        />
        <input v-else v-model="forms[kind].confirm" type="password" autocomplete="new-password" class="input" :class="{ 'input--invalid': errors[kind].confirm }" />
        <span v-if="errors[kind].confirm" class="field__error">{{ errors[kind].confirm }}</span>
      </div>

      <button class="btn btn--primary" type="submit" :disabled="saving === kind">
        <span v-if="saving === kind" class="spinner" /> Simpan {{ FORMS[kind].label }}
      </button>
    </form>

    <form v-if="!auth.mustChange" class="card panel" novalidate @submit.prevent="phone.step === 'form' ? requestOtp() : verifyOtp()">
      <div class="panel__head">
        <div class="cms-icon"><MessageCircle :size="20" /></div>
        <div>
          <h2>Ganti No. WhatsApp</h2>
          <p>Dipakai untuk masuk dan menerima notifikasi. Nomor baru diverifikasi dengan kode OTP lewat WhatsApp.</p>
        </div>
      </div>

      <div class="current-phone">No. WhatsApp saat ini: <strong>{{ auth.user?.no_wa || 'belum diisi' }}</strong></div>

      <template v-if="phone.step === 'form'">
        <div class="field">
          <label class="field__label">No. WhatsApp Baru</label>
          <input
            :value="phone.no_wa"
            inputmode="numeric"
            maxlength="15"
            autocomplete="tel"
            placeholder="08xxxxxxxxxx"
            class="input"
            :class="{ 'input--invalid': phone.errors.no_wa }"
            @input="onPhoneInput"
          />
          <span v-if="phone.errors.no_wa" class="field__error">{{ phone.errors.no_wa }}</span>
          <span v-else class="field__hint">Pastikan nomor ini aktif di WhatsApp; kode OTP dikirim ke nomor ini.</span>
        </div>
        <div class="field">
          <label class="field__label">{{ isStaffPortal() ? 'Password' : 'PIN' }} Saat Ini</label>
          <input
            v-if="isStaffPortal()"
            v-model="phone.secret"
            type="password"
            autocomplete="current-password"
            class="input"
            :class="{ 'input--invalid': phone.errors.secret }"
          />
          <input
            v-else
            :value="phone.secret"
            type="password"
            inputmode="numeric"
            maxlength="6"
            autocomplete="current-password"
            class="input"
            :class="{ 'input--invalid': phone.errors.secret }"
            @input="onDigits(phone, 'secret', $event)"
          />
          <span v-if="phone.errors.secret" class="field__error">{{ phone.errors.secret }}</span>
          <span v-else class="field__hint">Untuk memastikan yang mengganti nomor adalah pemilik akun.</span>
        </div>
        <button class="btn btn--primary" type="submit" :disabled="phone.busy || !phone.no_wa || !phone.secret">
          <span v-if="phone.busy" class="spinner" /> Kirim Kode OTP
        </button>
      </template>

      <template v-else>
        <p class="otp-info">Kode OTP 6 digit sudah dikirim ke WhatsApp <strong>{{ phone.sentTo }}</strong>. Berlaku 5 menit.</p>
        <div class="field">
          <label class="field__label">Kode OTP</label>
          <input
            :value="phone.otp"
            inputmode="numeric"
            maxlength="6"
            autocomplete="one-time-code"
            class="input otp-input"
            :class="{ 'input--invalid': phone.errors.otp }"
            @input="onDigits(phone, 'otp', $event)"
          />
          <span v-if="phone.errors.otp" class="field__error">{{ phone.errors.otp }}</span>
        </div>
        <div class="otp-actions">
          <button class="btn btn--primary" type="submit" :disabled="phone.busy || phone.otp.length !== 6">
            <span v-if="phone.busy" class="spinner" /> Verifikasi &amp; Simpan
          </button>
          <button class="btn btn--ghost" type="button" :disabled="phone.busy || phone.resendIn > 0" @click="phone.step = 'form'">
            {{ phone.resendIn > 0 ? `Kirim ulang (${phone.resendIn} dtk)` : 'Kirim ulang / ganti nomor' }}
          </button>
          <button class="btn btn--ghost" type="button" :disabled="phone.busy" @click="cancelPhone">Batal</button>
        </div>
      </template>
    </form>
  </div>
</template>

<style scoped>
.alert { display: flex; gap: 12px; align-items: flex-start; padding: 16px 18px; margin-bottom: 20px; border-radius: var(--radius-lg); background: var(--warning-soft); color: var(--warning); border: 1px solid #f3d9a7; }
.alert strong { display: block; color: var(--text); }
.alert p { margin-top: 2px; color: var(--muted); font-size: 14px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px; align-items: start; }
.panel { padding: 22px; display: flex; flex-direction: column; gap: 16px; }
.panel--focus { border-color: var(--warning); box-shadow: 0 0 0 3px var(--warning-soft); }
.panel__head { display: flex; gap: 12px; align-items: center; }
.panel__head h2 { font-size: 17px; }
.panel__head p { color: var(--muted); font-size: 13px; margin-top: 2px; }
.panel .btn { align-self: flex-start; }
.current-phone { padding: 10px 12px; border-radius: var(--radius); background: var(--surface-muted); font-size: 14px; }
.otp-info { font-size: 14px; color: var(--muted); }
.otp-input { letter-spacing: 0.5em; font-size: 20px; font-weight: 700; text-align: center; max-width: 220px; }
.otp-actions { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
