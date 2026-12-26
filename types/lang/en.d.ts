declare namespace _default {
    let name: string;
    let ui: {
        'level.error': string;
        'level.warn': string;
        'level.info': string;
        'level.ok': string;
        checks: string;
        code: string;
        working: string;
        fix: string;
        read: string;
        other: string;
        'hint.math': string;
        'hint.code': string;
        'verdict.error': string;
        'verdict.warn': string;
        'verdict.ok': string;
        'app.title': string;
        'app.tagline': string;
        'tab.explain': string;
        'tab.trace': string;
        'tab.convert': string;
        'tab.explain.about': string;
        'tab.trace.about': string;
        'tab.convert.about': string;
        'input.numbers': string;
        'input.placeholder': string;
        'opt.unknown': string;
        'opt.auto': string;
        'opt.engine': string;
        'opt.api': string;
        'opt.as': string;
        'opt.layout': string;
        'opt.layout.row': string;
        'opt.layout.column': string;
        'opt.more': string;
        'opt.unit': string;
        'opt.unit.deg': string;
        'opt.unit.rad': string;
        'opt.quat': string;
        'as.model': string;
        'as.view': string;
        'as.projection': string;
        'as.mvp': string;
        'as.quaternion': string;
        'as.euler': string;
        'as.point': string;
        'as.direction': string;
        'as.camera': string;
        'trace.mode.parts': string;
        'trace.mode.one': string;
        'trace.mvp': string;
        'trace.projection': string;
        'trace.view': string;
        'trace.model': string;
        'trace.placeholder': string;
        'trace.placeholder.optional': string;
        'trace.shape.point': string;
        'trace.shape.triangle': string;
        'trace.point': string;
        'trace.corner': string;
        'trace.viewport': string;
        'trace.cull': string;
        'trace.cull.default': string;
        'trace.cull.back': string;
        'trace.cull.front': string;
        'trace.cull.none': string;
        'convert.from': string;
        'convert.to': string;
        'convert.swap': string;
        'convert.api-only': string;
        'convert.placeholder': string;
        'convert.mode': string;
        'convert.mode.front': string;
        'convert.mode.look': string;
        clear: string;
        copy: string;
        copied: string;
        'copy.failed': string;
        'copy.text': string;
        share: string;
        'examples.title': string;
        'examples.hint': string;
        'picture.title': string;
        'picture.reset': string;
        'picture.hint': string;
        'screen.title': string;
        'screen.caption': string;
        'screen.some': string;
        'screen.none': string;
        'code.note': string;
        'code.engine': string;
        'empty.explain.title': string;
        'empty.explain.body': string;
        'empty.explain.1': string;
        'empty.explain.2': string;
        'empty.explain.3': string;
        'empty.trace.title': string;
        'empty.trace.body': string;
        'empty.trace.1': string;
        'empty.trace.2': string;
        'empty.trace.3': string;
        'empty.convert.title': string;
        'empty.convert.body': string;
        'empty.convert.1': string;
        'empty.convert.2': string;
        'empty.convert.3': string;
        'problem.title': string;
        'problem.matrix16': string;
        'problem.point3': string;
        'problem.viewport': string;
        'problem.convert-input': string;
        'problem.convert-projection': string;
        'problem.convert-engine': string;
        'theme.dark': string;
        'theme.light': string;
        'foot.privacy': string;
        'foot.cli': string;
        'foot.numbers': string;
    };
    let messages: {
        'what.matrix': string;
        'what.matrix-broken': string;
        'what.matrix-unknown': string;
        'what.matrix2d': string;
        'what.affine.identity': string;
        'what.affine.translation': string;
        'what.affine.rotation': string;
        'what.affine.scale': string;
        'what.affine.rigid': string;
        'what.affine.similarity': string;
        'what.affine.trs': string;
        'what.affine.sheared': string;
        'what.affine.singular': string;
        'what.mat3.identity': string;
        'what.mat3.translation': string;
        'what.mat3.rotation': string;
        'what.mat3.rigid': string;
        'what.mat3.scale': string;
        'what.mat3.similarity': string;
        'what.mat3.trs': string;
        'what.mat3.sheared': string;
        'what.mat3.singular': string;
        'what.view': string;
        'what.perspective': string;
        'what.orthographic': string;
        'what.viewprojection': string;
        'what.mvp': string;
        'what.viewprojection-ortho': string;
        'what.quat': string;
        'what.euler': string;
        'what.euler-engine': string;
        'what.vec3': string;
        'what.direction': string;
        'what.vec4': string;
        'what.nothing': string;
        'what.convert': string;
        'what.convert-projection': string;
        'what.trace': string;
        'what.trace.visible': string;
        'what.trace.partly': string;
        'what.trace.hidden': string;
        'what.trace.culled': string;
        'what.trace.no-projection': string;
        'what.trace.visible.triangle': string;
        'what.trace.partly.triangle': string;
        'what.trace.hidden.triangle': string;
        'what.trace.culled.triangle': string;
        'what.trace.no-projection.triangle': string;
        'note.layout.same': string;
        'note.layout.told': string;
        'note.layout.detected': string;
        'note.layout.assumed': string;
        'note.layout.assumed-3x3': string;
        'note.layout.godot-transform3d': string;
        'note.layout.godot-basis': string;
        'note.layout.godot-projection': string;
        'note.layout.mismatch': string;
        'layout.as-written': string;
        'layout.transposed': string;
        'layout3.as-written': string;
        'layout3.transposed': string;
        'layout.short.as-written': string;
        'layout.short.transposed': string;
        'layout.short.rows-3x4': string;
        'layout.short.axes-4x3': string;
        'layout.short.cframe': string;
        'source.option': string;
        'source.format': string;
        'source.engine': string;
        'evidence.affine-row': string;
        'evidence.perspective-row': string;
        'evidence.camera-rows': string;
        'evidence.camera-unit': string;
        'evidence.none': string;
        'evidence.symmetric': string;
        'confidence.told': string;
        'confidence.certain': string;
        'confidence.likely': string;
        'confidence.assumed': string;
        'confidence.same': string;
        'confidence.matched': string;
        'note.layout12.rows-3x4': string;
        'note.layout12.axes-4x3': string;
        'note.layout12.cframe': string;
        'note.noise': string;
        'note.quat.order': string;
        'note.quat.order-assumed': string;
        'note.euler.unit': string;
        'note.euler.unit-engine': string;
        'note.euler.unit-guessed': string;
        'note.euler.unit-assumed': string;
        'unit.deg': string;
        'unit.rad': string;
        'note.euler.order': string;
        'note.euler.order-fixed': string;
        'note.trs.composed': string;
        'note.trs.euler': string;
        'note.trace.matrix': string;
        'note.trace.depth-assumed': string;
        'note.trace.depth-told': string;
        'note.trace.no-viewport': string;
        'note.convert.mode-front': string;
        'note.convert.mode-look': string;
        'note.convert.camera': string;
        'label.position': string;
        'label.rotation': string;
        'label.quaternion': string;
        'label.euler-in': string;
        'label.scale': string;
        'label.shear': string;
        'label.camera-position': string;
        'label.looks-toward': string;
        'label.up': string;
        'label.right': string;
        'label.fov-vertical': string;
        'label.fov-horizontal': string;
        'label.aspect': string;
        'label.near': string;
        'label.far': string;
        'label.depth-range': string;
        'label.looks-down': string;
        'label.off-center': string;
        'label.box-x': string;
        'label.box-y': string;
        'label.box-centre': string;
        'label.box-size': string;
        'label.at-distance': string;
        'label.includes-scale': string;
        'label.handedness': string;
        'label.components': string;
        'label.length': string;
        'label.as-given': string;
        'label.forward-to': string;
        'label.up-to': string;
        'label.euler-reading': string;
        'label.unit-vector': string;
        'label.w': string;
        'label.amount-right': string;
        'label.amount-up': string;
        'label.amount-front': string;
        'label.from-camera': string;
        'label.depth-value': string;
        'label.direction': string;
        'label.swap': string;
        'label.swap-check': string;
        'label.ndc-y': string;
        'value.none': string;
        'value.axis-angle': string;
        'value.infinite': string;
        'value.depth.gl': string;
        'value.depth.zo': string;
        'value.depth.zo-rev': string;
        'value.depth.gl-rev': string;
        'value.look-neg-z': string;
        'value.look-pos-z': string;
        'value.depth-step': string;
        'value.parity-right': string;
        'value.parity-left': string;
        'value.from-camera': string;
        'value.swap-check': string;
        'value.hand-changes': string;
        'value.hand-same': string;
        'value.depth-change': string;
        'value.y-same': string;
        'value.y-flipped': string;
        'word.ahead': string;
        'word.behind': string;
        'word.left-handed': string;
        'word.right-handed': string;
        'word.ccw': string;
        'word.cw': string;
        'word.unset': string;
        'word.cull-none': string;
        'word.cull-back': string;
        'word.cull-front': string;
        'word.the-point': string;
        'word.whole-triangle': string;
        'word.mode-front': string;
        'word.mode-look': string;
        'hint.mirrored': string;
        'hint.uniform': string;
        'hint.look-neg-z': string;
        'hint.look-neg-z-engine': string;
        'hint.look-pos-z-engine': string;
        'hint.aspect-name': string;
        'hint.assumed': string;
        'hint.told-by-api': string;
        'scene.camera': string;
        'scene.point': string;
        'scene.far-cut': string;
        'scene.axes-of': string;
        'scene.axes-default': string;
        'scene.caption.generic': string;
        'scene.caption.transform': string;
        'scene.caption.view': string;
        'scene.caption.projection': string;
        'scene.caption.projection-cut': string;
        'scene.caption.orthographic': string;
        'scene.caption.camera': string;
        'scene.caption.camera-cut': string;
        'scene.caption.trace': string;
        'scene.caption.trace-no-camera': string;
        'scene.caption.rotation': string;
        'scene.caption.point': string;
        'scene.caption.direction': string;
        'hint.rough': string;
        'hint.width': string;
        'hint.height': string;
        'hint.includes-scale': string;
        'hint.object-units': string;
        'hint.off-center': string;
        'hint.quat': string;
        'hint.along-axis': string;
        'hint.w-zero': string;
        'hint.w-one': string;
        'hint.w-divide': string;
        'hint.units': string;
        'block.matrix': string;
        'block.as-written': string;
        'block.matrix-built': string;
        'block.transform': string;
        'block.as-transform': string;
        'block.as-view': string;
        'block.as-orthographic': string;
        'block.projection': string;
        'block.depth-precision': string;
        'block.depth-precision-float': string;
        'block.camera': string;
        'block.rotation': string;
        'block.quat-w-first': string;
        'block.euler-readings': string;
        'block.vector': string;
        'block.in-engine': string;
        'block.journey': string;
        'block.corner': string;
        'block.swap': string;
        'block.convert-front': string;
        'block.convert-look': string;
        'block.for-api': string;
        'block.clip-fix': string;
        'line.clip-fix': string;
        'line.unit-length': string;
        'stage.model': string;
        'stage.view': string;
        'stage.projection': string;
        'stage.mvp': string;
        'space.local': string;
        'space.world': string;
        'space.view': string;
        'space.input': string;
        'space.clip': string;
        'space.ndc': string;
        'space.pixel': string;
        'by.model': string;
        'by.view': string;
        'by.projection': string;
        'by.combined': string;
        'by.divide': string;
        'by.viewport': string;
        'math.affine.parts': string;
        'math.affine.det': string;
        'math.affine.scale': string;
        'math.affine.rotation': string;
        'math.view.position': string;
        'math.view.axes': string;
        'math.proj.shape': string;
        'math.proj.fov': string;
        'math.proj.aspect': string;
        'math.proj.depth': string;
        'math.proj.planes.gl': string;
        'math.proj.planes.zo': string;
        'math.proj.planes.zo-rev': string;
        'math.proj.planes.gl-rev': string;
        'math.ortho.shape': string;
        'math.ortho.box': string;
        'math.depth.step': string;
        'math.depth.step-ortho': string;
        'math.cam.rows': string;
        'math.cam.position': string;
        'math.cam.fov': string;
        'math.cam.depth': string;
        'math.quat.axis-angle': string;
        'math.quat.matrix': string;
        'math.euler.order': string;
        'math.euler.orders': string;
        'math.2d': string;
        'math.trace.clip': string;
        'math.trace.pixel': string;
        'math.convert.point': string;
        'math.convert.matrix': string;
        'math.convert.quat': string;
        'math.clipfix': string;
        'affine.singular.axes': string;
        'proj.fov-degrees.flipped': string;
        'trace.outside.pixels': string;
        'trace.outside.by': string;
        'trace.visible.pixel': string;
        'trace.whatif.pixel': string;
        'trace.triangle.mirrored': string;
    };
    let findings: {
        'input.collapsed': {
            title: string;
            body: string;
        };
        'input.empty': {
            title: string;
            body: string;
        };
        'input.no-numbers': {
            title: string;
            body: string;
        };
        'input.count': {
            title: string;
            body: string;
        };
        'value.not-finite': {
            title: string;
            body: string[];
        };
        'value.junk': {
            title: string;
            body: string;
        };
        'layout.mismatch': {
            title: string;
            body: string[];
            math: string;
        };
        'matrix.w-zero': {
            title: string;
            body: string;
        };
        'matrix.unknown': {
            title: string;
            body: string;
        };
        'affine.w-not-one': {
            title: string;
            body: string;
        };
        'affine.ok': {
            title: string;
            body: string;
        };
        'mat3.ok': {
            title: string;
            body: string;
        };
        'view.ok': {
            title: string;
            body: string;
        };
        'affine.singular': {
            title: string;
            body: string[];
        };
        'affine.shear': {
            title: string;
            body: string[];
        };
        'affine.scale-after-rotation': {
            title: string;
            body: string[];
        };
        'affine.drift': {
            title: string;
            body: string;
        };
        'affine.mirrored': {
            title: string;
            body: string[];
        };
        'view.mirrored': {
            title: string;
            body: string;
        };
        'view.scaled': {
            title: string;
            body: string;
        };
        'affine.nonuniform': {
            title: string;
            body: string;
            math: string;
        };
        'affine.unit-scale': {
            title: string;
            body: string;
        };
        'affine.far-origin': {
            title: string;
            body: string;
        };
        'affine.maybe-orthographic': {
            title: string;
            body: string;
        };
        'euler.gimbal': {
            title: string;
            body: string;
        };
        'proj.ok': {
            title: string;
            body: string;
        };
        'proj.depth-constant': {
            title: string;
            body: string;
        };
        'proj.near-not-positive': {
            title: string;
            body: string;
        };
        'proj.far-not-beyond-near': {
            title: string;
            body: string;
        };
        'proj.w-scale': {
            title: string;
            body: string;
        };
        'proj.fov-degrees': {
            title: string;
            body: string[];
        };
        'proj.fov-narrow': {
            title: string;
            body: string;
        };
        'proj.fov-wide': {
            title: string;
            body: string;
        };
        'proj.flip-y': {
            title: string;
            body: string[];
        };
        'proj.vulkan-no-flip': {
            title: string;
            body: string;
        };
        'proj.flip-x': {
            title: string;
            body: string;
        };
        'proj.off-center': {
            title: string;
            body: string;
        };
        'proj.jitter': {
            title: string;
            body: string;
        };
        'proj.aspect-mismatch': {
            title: string;
            body: string;
        };
        'proj.gl-on-zo': {
            title: string;
            body: string[];
        };
        'proj.zo-on-gl': {
            title: string;
            body: string;
        };
        'proj.reversed': {
            title: string;
            body: string;
        };
        'proj.infinite-far': {
            title: string;
            body: string;
        };
        'proj.convention-ambiguous': {
            title: string;
            body: string;
        };
        'proj.depth-precision': {
            title: string;
            body: string[];
        };
        'proj.look-mismatch': {
            title: string;
            body: string;
        };
        'cam.ok': {
            title: string;
            body: string;
        };
        'cam.skewed': {
            title: string;
            body: string;
        };
        'cam.depth-unusual': {
            title: string;
            body: string;
        };
        'cam.no-position': {
            title: string;
            body: string;
        };
        'cam.scaled': {
            title: string;
            body: string;
        };
        'cam.depth-ratio': {
            title: string;
            body: string;
        };
        'quat.ok': {
            title: string;
            body: string;
        };
        'quat.identity': {
            title: string;
            body: string;
        };
        'quat.zero': {
            title: string;
            body: string;
        };
        'quat.not-unit': {
            title: string;
            body: string;
        };
        'quat.far-from-unit': {
            title: string;
            body: string;
        };
        'quat.negative-w': {
            title: string;
            body: string;
        };
        'quat.order-unknown': {
            title: string;
            body: string;
        };
        'euler.ok': {
            title: string;
            body: string;
        };
        'euler.engine-needed': {
            title: string;
            body: string;
        };
        'euler.same-everywhere': {
            title: string;
            body: string;
        };
        'euler.degrees-in-radians': {
            title: string;
            body: string;
        };
        'euler.radians-in-degrees': {
            title: string;
            body: string;
        };
        'vec.plain': {
            title: string;
            body: string;
        };
        'vec.zero': {
            title: string;
            body: string;
        };
        'vec.not-unit': {
            title: string;
            body: string;
        };
        'convert.ok': {
            title: string;
            body: string;
        };
        'convert.projection-ok': {
            title: string;
            body: string;
        };
        'convert.same': {
            title: string;
            body: string;
        };
        'convert.units': {
            title: string;
            body: string;
        };
        'convert.two-ways': {
            title: string;
            body: string;
        };
        'convert.fbx-unreal': {
            title: string;
            body: string;
        };
        'convert.projection-not-from': {
            title: string;
            body: string;
        };
        'convert.y-flip-winding': {
            title: string;
            body: string;
        };
        'trace.visible': {
            title: string;
            body: string;
        };
        'trace.visible.triangle': {
            title: string;
            body: string;
        };
        'trace.still-invisible': {
            title: string;
            body: string;
        };
        'trace.outside.left': {
            title: string;
            body: string;
        };
        'trace.outside.right': {
            title: string;
            body: string;
        };
        'trace.outside.top': {
            title: string;
            body: string;
        };
        'trace.outside.bottom': {
            title: string;
            body: string;
        };
        'trace.outside.behind': {
            title: string;
            body: string[];
        };
        'trace.outside.near': {
            title: string;
            body: string;
        };
        'trace.outside.far': {
            title: string;
            body: string;
        };
        'trace.outside.not-finite': {
            title: string;
            body: string;
        };
        'trace.outside.w-zero': {
            title: string;
            body: string;
        };
        'trace.triangle.partly': {
            title: string;
            body: string;
        };
        'trace.triangle.edge-on': {
            title: string;
            body: string;
        };
        'trace.triangle.culled': {
            title: string;
            body: string[];
        };
        'trace.triangle.front': {
            title: string;
            body: string;
        };
        'trace.triangle.back': {
            title: string;
            body: string;
        };
        'trace.triangle.winding': {
            title: string;
            body: string;
        };
        'trace.whatif.transpose': {
            title: string;
            body: string;
        };
        'trace.whatif.invert-view': {
            title: string;
            body: string;
        };
        'trace.whatif.flip-look': {
            title: string;
            body: string;
        };
        'trace.whatif.depth-gl': {
            title: string;
            body: string;
        };
        'trace.depth-gl-on-zo': {
            title: string;
            body: string;
        };
        'trace.depth-zo-on-gl': {
            title: string;
            body: string;
        };
        'trace.no-projection': {
            title: string;
            body: string;
        };
        'trace.layout-mismatch': {
            title: string;
            body: string;
        };
        'trace.product.ok': {
            title: string;
            body: string;
        };
        'trace.product.reversed': {
            title: string;
            body: string;
        };
        'trace.product.transposed': {
            title: string;
            body: string;
        };
        'trace.product.other': {
            title: string;
            body: string;
        };
        'trace.product.none': {
            title: string;
            body: string;
        };
    };
}
export default _default;
