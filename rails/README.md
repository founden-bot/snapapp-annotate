# Image annotation for Rails

A form field for Rails whose pictures can be marked up. People draw arrows, boxes and text on an uploaded photo or screenshot, number the steps, crop it and cover what is private. Active Storage stores the finished picture.

![A finished picture with an arrow and a covered row](https://raw.githubusercontent.com/founden-bot/rails_image_annotation/main/art/editor.png)

- **It is an ordinary file field.** Your models, controllers and strong parameters stay as they are. No migration, no Node, nothing from other servers.
- **Covered is covered.** Blur, mosaic and solid covers are painted new and hold nothing of what was under them.
- **Light.** 3 KB on pages with the field, and 25 KB when somebody opens a picture.
- Works with `form_with`, Simple Form, Active Admin, direct uploads and Turbo, on Propshaft and Sprockets.
- 24 languages, mouse, pen and touch. Rails 7.0 and newer.

[Try the editor in your browser](https://snapapp.im/annotate/rails?utm_source=rubygems&utm_medium=readme)

## Install

```bash
bundle add rails_image_annotation
```

## Use it

```erb
<%= form_with model: @ticket do |form| %>
  <%= form.image_annotation_field :screenshot %>
  <%= form.submit %>
<% end %>
```

```ruby
class Ticket < ApplicationRecord
  has_one_attached :screenshot
end
```

It takes the place of `file_field` in a form you already have, and brings its own script. A picture that the record already has can be marked up as well: the new one replaces it, and Active Storage deletes the old one in a background job.

```erb
<%= form.image_annotation_field :photos,
      multiple: true,
      open_on_add: true,                     # mark each picture before it is uploaded
      screen_capture: true,                  # a "Take a screenshot" button beside the field
      tools: %w[arrow box text redact],      # only these, in this order
      annotation: { cropRatio: "1:1" },      # anything else
      direct_upload: true %>
```

The tools are `select`, `arrow`, `line`, `box`, `ellipse`, `pen`, `highlight`, `text`, `step`, `redact`, `spotlight` and `crop`. Every other option of the editor goes in `annotation`: `color`, `colors`, `size`, `redactStyle` (`solid`, `mosaic` or `blur`), `cropRatio`, `cropRatios`, `output`, `theme` and `strings`. [What each one does](https://snapapp.im/annotate/docs?utm_source=rubygems&utm_medium=readme). For every field at once, use `RailsImageAnnotation.options = { ... }` in an initializer.

### Simple Form, Active Admin and other form builders

Give their file input our attributes, and put the script once on the page:

```erb
<%= f.input :screenshot, as: :file, input_html: image_annotation_attributes(@ticket.screenshot) %>
<%= image_annotation_script %>
```

## Good to know

- **Stored pictures come through your app** (Active Storage's proxy), so a bucket needs no extra CORS rule for the editor. If your app replaces Active Storage's own routes, pass an address: `image_annotation_attributes("/tickets/1/screenshot")`.
- **Deleting the old picture** needs a running job queue, since Active Storage purges it later. With `open_on_add: true` there is no such file: only the finished picture is uploaded.
- **Several pictures**: with `has_many_attached`, people mark up the pictures they are adding. Stored ones have no button.
- **Content Security Policy**: everything comes from your own assets. Allow `img-src blob: data:`.
- **SVG and GIF** files stay ordinary uploads.

## License

The field is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A package, theme or starter kit that other developers build with | $1,490 once |

```bash
SNAPAPP_ANNOTATE_KEY=SA1...
```

[Get a license](https://snapapp.im/annotate/rails?utm_source=rubygems&utm_medium=readme#license): the key arrives at once and works offline, and Stripe sends the invoice. Questions: hello@snapapp.im

## Tests

Every version is pressed through in a real Rails app with Active Storage, in Chrome, Firefox and Safari's engine ([the tests](https://github.com/founden-bot/rails_image_annotation/tree/main/test)). The two scripts in `app/assets` are built from [snapapp-annotate](https://github.com/founden-bot/snapapp-annotate/tree/main/form-field).
