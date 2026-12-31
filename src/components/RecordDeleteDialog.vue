<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";

type DeleteAction = "replay" | "record" | null;

const props = defineProps<{
	game: string;
	title: string;
	hasReplay: boolean;
}>();

const emit = defineEmits<{
	done: [action: DeleteAction];
}>();

function close(action: DeleteAction) {
	emit("done", action);
}

function onKeydown(e: KeyboardEvent) {
	if (e.key === "Escape") close(null);
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
	<div class="rd-backdrop" @click.self="close(null)">
		<div
			class="rd-dialog"
			role="dialog"
			aria-modal="true"
			aria-labelledby="rd-title">
			<p class="rd-eyebrow">{{ props.game }} · 对局记录</p>
			<h2 id="rd-title" class="rd-title">删除这一局？</h2>
			<p class="rd-desc">{{ props.title }}</p>
			<div class="rd-actions">
				<button
					v-if="props.hasReplay"
					type="button"
					class="rd-btn rd-btn-replay"
					@click="close('replay')">
					仅删除回放，保留战绩
				</button>
				<button
					type="button"
					class="rd-btn rd-btn-danger"
					@click="close('record')">
					删除这条记录
				</button>
				<button
					type="button"
					class="rd-btn rd-btn-cancel"
					@click="close(null)">
					取消
				</button>
			</div>
		</div>
	</div>
</template>

<style scoped>
.rd-backdrop {
	position: fixed;
	inset: 0;
	z-index: 10000;
	display: grid;
	place-items: center;
	padding: 20px;
	background: rgb(0 0 0 / 0.72);
}

.rd-dialog {
	width: min(100%, 400px);
	padding: 28px;
	border-radius: 20px;
	background: #101216;
	color: var(--bone);
}

.rd-eyebrow {
	margin: 0;
	font-size: calc(12px * var(--ui-small-fs));
	letter-spacing: 0.06em;
	color: rgb(242 239 231 / 0.45);
}

.rd-title {
	margin: 10px 0 0;
	font-size: 24px;
	line-height: 1.2;
	font-weight: 650;
	letter-spacing: -0.02em;
}

.rd-desc {
	margin: 10px 0 0;
	font-size: calc(14px * var(--ui-fs));
	line-height: 1.6;
	color: rgb(242 239 231 / 0.6);
	overflow-wrap: anywhere;
}

.rd-actions {
	display: flex;
	flex-direction: column;
	gap: 8px;
	margin-top: 24px;
}

.rd-btn {
	width: 100%;
	padding: 11px 16px;
	border: 0;
	border-radius: 10px;
	font: inherit;
	font-size: calc(14px * var(--ui-fs));
	font-weight: 600;
	cursor: pointer;
	text-align: center;
	transition: opacity 0.16s ease;
}

.rd-btn:hover {
	opacity: 0.86;
}

.rd-btn:focus-visible {
	outline: 2px solid #eed08f;
	outline-offset: 2px;
}

.rd-btn-replay {
	background: #dcb56b;
	color: #14110a;
}

.rd-btn-danger {
	background: rgb(248 113 113 / 0.14);
	color: #fca5a5;
}

.rd-btn-cancel {
	background: rgb(242 239 231 / 0.07);
	color: rgb(242 239 231 / 0.75);
}
</style>
