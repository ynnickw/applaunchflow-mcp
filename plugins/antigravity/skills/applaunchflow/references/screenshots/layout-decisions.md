# Layout decisions

`editor_catalog` mode options lists the fields of an element type. For the full contracts use `get_editing_reference` with symbols such as `Layout`, `Screen`, `ScreenshotNode`, `TextNode` or `Model3DConfig`.

| Desired change | Decision |
| --- | --- |
| Move text or a device | Canvas pixels per screen. Text is placed by its top-left corner, a screenshot by its center |
| Resize a device | `scale` on the screenshot node. `model3D.scale` is legacy |
| Change typography | `style_text` or rich text attributes, with exact family names from `list_media` kind fonts |
| Change all linked colors | `themeColors` roles on the layout. Literal colors can be overridden by `colorRefs` |
| Change stacking | One `zIndex` order across all elements of a screen. `set_z_order` moves an element to the front or back |
| Replace a screenshot | Changes both platforms unless `platform` names one |
| Fit screen content | contain fits, cover crops, stretch distorts. `contentTransform` pans and zooms |
| Let an element reach the next screen | `extend_across_screens`, or `overflow` true |
| One shape through several screens | `extend_across_screens` with `screens`. The gap between screens is intended, so change `screenshotGap` only on request |
| Turn a device | `rotation` and `tiltAngle` are degrees, `model3D` rotations are radians. `contentOrientation` keeps the pixels upright |
| Laptop opening | `lidOpen` from 0 to 1, with a model that supports it |
| Edit one phone size | Open it with its `format`. It has its own geometry and images after the first save |
| Photo or texture panorama | `panoramaBackground` spans screens. Screen backgrounds and gradients cover it |

Opacity uses 0 to 100. null removes a field. To face the camera keep `model3D` and set its three rotations to 0. Uploading an image never binds it to a design.
