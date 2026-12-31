<script setup lang="ts">
import { ref, useTemplateRef, watch } from "vue";
import { AppButtonVue } from "@/shared/ui";
import { cn, createLiquidGlass } from "@/shared/lib";

interface NavigationLink {
  label: string;
  href: string;
}

defineProps<{
  navigationLinks: NavigationLink[];
}>();

const isMenuOpen = ref(false);
const menuElement = useTemplateRef("menu");

// The closed menu isn't seen, so its glass is only drawn once it first opens.
watch(
  isMenuOpen,
  () => {
    if (menuElement.value) createLiquidGlass(menuElement.value);
  },
  { once: true },
);

function toggleMenu() {
  isMenuOpen.value = !isMenuOpen.value;
}

function closeMenu() {
  isMenuOpen.value = false;
}
</script>

<template>
  <div class="md:hidden">
    <AppButtonVue
      variant="icon"
      aria-label="Toggle navigation menu"
      :aria-expanded="isMenuOpen"
      data-liquid-glass
      class-name="size-13 liquid-glass bg-(--glass-tint) hover:rotate-0 hover:bg-white/70"
      @click="toggleMenu"
    >
      <svg viewBox="0 0 24 24" class="size-5" fill="none" aria-hidden="true">
        <path
          d="M5 8h14M5 16h14"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
        />
      </svg>
    </AppButtonVue>

    <nav
      ref="menu"
      :class="
        cn(
          'liquid-glass absolute inset-x-0 top-15.5 flex origin-top flex-col rounded-3xl p-3 transition duration-300 [--glass-blur:1rem] [--glass-tint:rgb(255_255_255/0.72)]',
          isMenuOpen
            ? 'translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-y-3 scale-95 opacity-0',
        )
      "
      :inert="!isMenuOpen"
      aria-label="Mobile navigation"
    >
      <a
        v-for="navigationLink in navigationLinks"
        :key="navigationLink.href"
        :href="navigationLink.href"
        class="rounded-2xl px-4 py-3 text-base font-medium hover:bg-white/60"
        @click="closeMenu"
      >
        {{ navigationLink.label }}
      </a>
    </nav>
  </div>
</template>
