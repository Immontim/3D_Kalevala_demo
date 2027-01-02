import { MathUtils, Vector3, Vector4, type Material, type Object3D } from "three";

/** Pelastuskohtauksessa voi olla kaksi hoidettavaa. Varvut painuvat myös
 * makuulle retkahtavan alle. Sama lasku toimii kiinteässä ja vaihtuvassa metsässä. */
export class WoundCover {
  private count = { value: 0 };
  private centers = [new Vector4(), new Vector4()];
  private axes = [new Vector4(), new Vector4()];
  private up = new Vector3();

  reset() { this.count.value = 0; }

  add(root: Object3D, yaw: number, time: number) {
    const i = this.count.value;
    if (time <= 0.6 || i >= this.centers.length) return;
    const { x, y, z } = root.position;
    const n = this.up.set(0, 1, 0).applyQuaternion(root.quaternion);
    this.centers[i].set(x, y, z, MathUtils.smoothstep(time, 0.6, 1.25));
    this.axes[i].set(Math.sin(yaw), Math.cos(yaw), -n.x / n.y, -n.z / n.y);
    this.count.value++;
  }

  material(base: Material) {
    const m = base.clone();
    m.customProgramCacheKey = () => base.customProgramCacheKey() + "|woundCover";
    m.onBeforeCompile = (shader, renderer) => {
      base.onBeforeCompile(shader, renderer);
      shader.uniforms.coverCount = this.count;
      shader.uniforms.coverCenters = { value: this.centers };
      shader.uniforms.coverAxes = { value: this.axes };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>
          uniform int coverCount;
          uniform vec4 coverCenters[2], coverAxes[2];`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          #ifdef USE_INSTANCING
          if (coverCount > 0) {
            vec3 p = (instanceMatrix * vec4(transformed, 1.)).xyz;
            float press = 0.;
            for (int i = 0; i < coverCount; i++) {
              vec4 c = coverCenters[i], a = coverAxes[i];
              vec2 d = p.xz - c.xz;
              vec2 offset = d - a.xy * clamp(dot(d, a.xy), -1.02, .44);
              float weight = c.w * (1. - smoothstep(.40, .70, length(offset)));
              press = max(press, weight * (p.y - c.y - dot(a.zw, d) + .015));
            }
            transformed.y -= press / instanceMatrix[1].y;
          }
          #endif`);
    };
    return m;
  }
}
