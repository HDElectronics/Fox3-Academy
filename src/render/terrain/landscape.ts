/** World km on both the disc and height tiles, even in enlarged galleries.
 * The 3072 working pixels in districts.py span 64 metres each. A much
 * longer undulation keeps opposite sides of very wide maps distinct. */
export const W_LANDSCAPE = /* glsl */ `
uniform sampler2D uDistricts, uValley, uFarm;
uniform float uRegions, uFields;
vec3 wLand(vec2 p, float px, float slopeDeg, float hN, float openG, vec2 dx, vec2 dy) {
  vec2 bend = 4. * sin(p.yx * vec2(.042, .057));
  vec2 q = (p + bend) / 196.608 + vec2(.42, .76);
  vec4 district = textureLod(uDistricts, q, log2(px * (2304. / 196.608)));
  // Roof marker in blue; dry plains are warmer than the river meadows.
  float town = smoothstep(.005, .093, district.b - district.g);
  vec3 region = district.rgb;
  region.b -= .18 * town;
  region *= region;
  float dry = smoothstep(-.075, .065, district.r - district.g);
  // About two pixels across a 200–350 m plot. Never key this to eye
  // height or slant distance: replay and pod cameras can zoom at any range.
  float broad = smoothstep(.095, .195, px * (1.32 - .37 * dry)) * uRegions;
  if (broad >= 1. || uFields < .5) return mix(uFieldB, region, uRegions);
  if (uRegions < .5) district = vec4(.44, .45, .29, .5);

  // Two surveys: narrow valley strips and broader plain fields. Use the
  // continuous ground derivatives, never the jump across a survey boundary.
  // A warp on a much longer period than the tiles breaks up repeats.
  vec2 local = p + 2.35 * sin(p.yx * vec2(.18, .157) + p * vec2(.061, .078));
  mat2 survey;
  if (dry < .41) survey = mat2(.98, -.48, .75, 1.31);
  else survey = mat2(.87, .5, -.5, .87);
  vec2 uv = survey * local / 20.4 + vec2(.44, .46);
  #ifdef W_CLOSE
  vec3 field = textureGrad(uValley, uv, survey * dx / 20.4, survey * dy / 20.4).rgb;
  #else
  vec3 field = textureLod(uValley, uv, log2(px * (dry < .41 ? 105. : 68.))).rgb;
  #endif
  vec3 crop = field * field;
  crop *= .97 + .16 * smoothstep(.24, .59, field.g);

  // Scallop forest edges at two scales with field margins and crowns.
  float rough = textureLod(uNoise, local * .154, 0.).r - .5;
  rough *= 1. - smoothstep(.012, .06, px);
  float forest = 1. - smoothstep(.18, .225, district.r + .095 * rough + .36 * (field.g - .37));
  float thicket = smoothstep(4., 18., slopeDeg + 3. * hN);
  forest = max(thicket, forest * uRegions) * (1. - openG);
  vec3 plots = crop * mix(vec3(.74, 1.08, .85), vec3(1.16, .99, .98), dry);
  plots *= 1. + 1.4 * (district.g - .45);
  vec3 wood = uForest * (1.22 + 1.1 * rough + 2.6 * (district.g - .28) + 1.3 * (field.g - .37));
  plots = mix(plots, wood, forest);
  plots = mix(plots, mix(uFieldC, uFieldB, .48), openG * (1. - smoothstep(.18, .55, field.r)) * .84);

  // At metre scale, follow the same survey with hedges and furrows, or
  // use the leafy channel under the trees. Keep the cleared pads open.
  if (uLandMode > .5 && px < .022) {
    #ifdef W_CLOSE
    vec4 detail = textureGrad(uFarm, uv * (20.4 / 1.024), survey * dx / 1.024, survey * dy / 1.024);
    #else
    vec4 detail = textureLod(uFarm, uv * (20.4 / 1.024), log2(px * 840.));
    #endif
    float close = 1. - smoothstep(.003, .022, px);
    plots = mix(plots, min(plots, uFieldC), close * .92);
    float grove = max(forest, (1. - smoothstep(.18, .33, field.r)) * (1. - openG));
    vec3 tint = vec3(1., .42, -.55) * (detail.g - .48);
    vec3 grain = mix(vec3(1.55 * (detail.r - .5)) + tint * .74, vec3((detail.b - .5) * 1.85), grove);
    grain += (detail.b - .5) * .57;
    #ifdef W_CLOSE
    vec4 clump = textureGrad(uFarm, p * 6.1, dx * 6.1, dy * 6.1);
    grain += vec3((clump.a - .5) * 1.08 + (clump.b - .5) * .52);
    #endif
    plots *= max(vec3(.22), 1. + grain * close);
  }

  // Let blocks and their individual roofs merge as they become subpixel.
  if (town > 0.) {
    vec2 street = mat2(.97, .24, -.24, .97) * local * vec2(26., 39.);
    float block = textureLod(uNoise, (floor(street * .16) + .5) / 256., 0.).r;
    street += .4 * block;
    float tile = textureLod(uNoise, (floor(street) + .5) / 256., 0.).r;
    vec2 centre = abs(fract(street) - .5);
    float roof = 1. - smoothstep(.24, .36, max(centre.x, centre.y));
    float houses = (.58 * tile + roof * (tile + .1) - .55) * (1. - smoothstep(.005, .032, px));
    vec3 roofs = uRock * max(.2, .8 + houses + rough * .84 + 2.5 * (district.g - .52));
    float blockDetail = 1. - smoothstep(.035, .12, px);
    float suburb = smoothstep(.43, .97, town + rough * .68 + (block - .65) * .81 * blockDetail);
    plots = mix(plots, roofs, suburb * (1. - openG));
  }

  // Alpha holds channels and raised road centrelines. A narrow band at
  // the crest connects the lanes even across diagonal texel boundaries.
  float edge = min(.14, px * 2.7);
  float river = 1. - smoothstep(.235 - edge, .265 + edge, district.a + .048 * rough);
  float road = 0.;
  if (district.a > .67) {
    vec2 delta = vec2(1. / 2304., 0.);
    vec2 slope = vec2(textureLod(uDistricts, q + delta, 0.).a - textureLod(uDistricts, q - delta, 0.).a,
                      textureLod(uDistricts, q + delta.yx, 0.).a - textureLod(uDistricts, q - delta.yx, 0.).a);
    float radius = length(slope);
    road = 1. - smoothstep(.039 - edge, .067 + edge, radius);
  }
  plots = mix(plots, mix(uSeaDeep, uSeaShallow, .24), river * (1. - openG));
  plots = mix(plots, mix(uRock, uSand, .56) * (1. + rough * .25), road * .74 * (1. - openG));
  return mix(plots, region, broad);
}`;
