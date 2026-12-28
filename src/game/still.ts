import * as THREE from 'three';

const every = THREE.Object3D.prototype.updateMatrixWorld;
/** Someone or something that comes and goes: while it is out of sight, nobody works out where its parts are. */
export function dozing<T extends THREE.Object3D>(o: T): T { o.updateMatrixWorld = function (force) { if (this.visible) every.call(this, force); }; return o; }
/** Part of the land: worked out once, and never again. Things added to it later must stand where their points say, unmoved. */
export function rooted<T extends THREE.Object3D>(o: T): T { every.call(o, true); o.updateMatrixWorld = () => undefined; return o; }
