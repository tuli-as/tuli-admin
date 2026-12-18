# What isn't Tuli's

The code is Tuli's and has the licence in [LICENSE](LICENSE), except what is listed here.

## The industry images

`public/tuli/bransjer/` has free images from Unsplash, cropped to small round pictures. They have the
[Unsplash License](https://unsplash.com/license), not the licence of the code.

| File | Photographer | The image on Unsplash |
| --- | --- | --- |
| `barberer.webp` | Nate Johnston | https://unsplash.com/photos/a-man-cutting-another-mans-hair-with-a-pair-of-scissors-tgPrIYnW3g4 |
| `butikk.webp` | Clay Banks | https://unsplash.com/photos/man-in-grey-crew-neck-t-shirt-smiling-to-woman-on-counter-Ox6SW103KtM |
| `frisor.webp` | Adam Winger | https://unsplash.com/photos/hairstylist-blow-drying-client-hair-FkAZqQJTbXM |
| `fysioterapeut.webp` | yury kirillov | https://unsplash.com/photos/a-man-getting-his-leg-examined-by-a-doctor-pbUWW-CBoqY |
| `helseklinikk.webp` | National Cancer Institute | https://unsplash.com/photos/doctor-talking-to-patient-in-clinic-tl447mekwuQ |
| `hudklinikk.webp` | Sum Sum | https://unsplash.com/photos/technician-performing-laser-hair-removal-on-a-clients-chin-iN2ObRIy5Mc |
| `hudpleie.webp` | kimia kazemi | https://unsplash.com/photos/a-person-receiving-a-facial-treatment-RbIcMsh0NSk |
| `massasje.webp` | Jakub Klucký | https://unsplash.com/photos/massage-therapist-giving-a-back-massage-7yeqemd-p90 |
| `negler.webp` | Giorgio Trovato | https://unsplash.com/photos/a-woman-getting-her-nails-done-at-a-nail-salon-gb6gtiTZKB8 |
| `nettbutikk.webp` | Rifki Kurniawan | https://unsplash.com/photos/woman-checking-package-with-phone-near-laptop-and-boxes-k63Or81F8-M |
| `personlig-trener.webp` | Jonathan Borba | https://unsplash.com/photos/woman-kneeling-beside-man-R0y_bEUjiOM |
| `solstudio.webp` | Margo Evardson | https://unsplash.com/photos/young-woman-in-bikini-relaxing-with-phone-and-sunglasses-Rp7M5hEojUw |
| `yoga.webp` | Jared Rice | https://unsplash.com/photos/woman-doing-yoga-meditation-on-brown-parquet-flooring-NTyBbu66_SI |

## The fonts

The fonts are fetched from Google Fonts when the site is built (`next/font/google`), and are not in the repository.
They have the [SIL Open Font License](https://openfontlicense.org).

## The packages

The packages in `package.json` have their own licences, which are in each package. They are only licences that can be
used together with AGPL: mostly MIT, Apache-2.0, ISC and BSD, LGPL for the image processing in `sharp` (which Next.js
uses), and AGPL for `ua-parser-js`, which comes with `@neondatabase/auth`.
