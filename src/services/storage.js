// localStorage com falhas tratadas. Dados da biblioteca ficam por usuário.
const PREFIX = 'exodus.v1.';

export function read(key) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key));
  } catch (error) {
    console.warn(error);
    return null;
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(error);
    return false;
  }
}
