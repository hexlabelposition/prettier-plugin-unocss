<template>
  <div class="flex p-4" />
</template>

<style scoped>
.a {
  @apply flex p-4;
}
</style>

<style lang="scss">
.a {
  .b {
    --at-apply: flex p-4;
  }
}
</style>
