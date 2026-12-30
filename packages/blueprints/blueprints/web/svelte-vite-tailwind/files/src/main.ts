import { mount } from 'svelte';

import App from './App.svelte';
import './index.css';

const target = document.getElementById('app');

if (!target) {
  throw new Error('No #app element in index.html');
}

mount(App, { target });
