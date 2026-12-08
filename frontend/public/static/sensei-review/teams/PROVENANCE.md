# Team namesake portraits: provenance

The Teams section of `/sensei-review` shows one portrait for each review team's namesake. This file lists the source, the licence and the processing of every raster in this folder.

Every fact is copied from the source record or read off the scan. Where the record says nothing, this file says "not stated".

## Files

For each namesake there are four files, all 4:5 and grayscale:

| File              | Size      | Use                           |
| ----------------- | --------- | ----------------------------- |
| `<name>-200.avif` | 200 x 250 | 1x                            |
| `<name>-400.avif` | 400 x 500 | 2x                            |
| `<name>-200.webp` | 200 x 250 | 1x, for browsers without AVIF |
| `<name>-400.webp` | 400 x 500 | 2x, for browsers without AVIF |

The card shows a portrait at most 200 CSS px wide. The credit line is printed on the image by the page and is not part of the file.

## Sources

| Namesake             | Kind of image                   | Date       | Held by                          | Licence as stated                                            | Credit line on the card                       |
| -------------------- | ------------------------------- | ---------- | -------------------------------- | ------------------------------------------------------------ | --------------------------------------------- |
| Paul Morphy          | Wood engraving by Winslow Homer | 1859       | Cleveland Museum of Art          | CC0 (Cleveland Museum of Art Open Access)                    | Winslow Homer, 1859 · Cleveland Museum of Art |
| Adolf Anderssen      | Lithograph, author not stated   | not stated | Cleveland Public Library         | RightsStatements.org "No Copyright - United States"          | Cleveland Public Library                      |
| Wilhelm Steinitz     | Photograph by Fritz Schumann    | not stated | Cleveland Public Library         | RightsStatements.org "No Copyright - United States"          | Fritz Schumann · Cleveland Public Library     |
| Emanuel Lasker       | Photograph, author not stated   | 1896       | Cleveland Public Library         | RightsStatements.org "No Copyright - United States"          | Cleveland Public Library                      |
| José Raúl Capablanca | Photograph by Harris & Ewing    | 1915       | Library of Congress              | "No known restrictions on publication"                       | Harris & Ewing · Library of Congress          |
| Alexander Alekhine   | Press photograph by Agence Rol  | 1922       | Bibliothèque nationale de France | Public domain (Wikimedia Commons tags PD-France and PD-1996) | Agence Rol · Bibliothèque nationale de France |

### Paul Morphy (`morphy-*`)

- Source page: https://clevelandart.org/art/1942.1472
- Downloaded from: https://openaccess-cdn.clevelandart.org/1942.1472/1942.1472_full.tif (SHA-1 `bc2c8ce8163fa90a468f237edf06dc467e46e98c`)
- Museum line: "Paul Morphy, The Chess Champion, 1859. Winslow Homer (American, 1836–1910). Wood engraving. The Cleveland Museum of Art, Purchase from the J. H. Wade Fund, 1942.1472"
- It is an engraving because no photograph of usable size was found.

### Adolf Anderssen (`anderssen-*`)

- Source record: http://cplorg.contentdm.oclc.org/cdm/ref/collection/p4014coll20/id/2532
- Downloaded from: https://commons.wikimedia.org/wiki/File:Anderssen,_Adolf_%22-1%22_-_DPLA_-_47806cb6f8700a399d355fa104d78620.jpg (SHA-1 `8479b5b55958d810fa4acebf86ab7ca2a473337c`)
- Title in the record: Anderssen, Adolf "#1". Printed on the sheet: "Lith. Anst. v. J. G. Bach, Leipzig".
- It is a lithograph because no photograph of usable size was found.

### Wilhelm Steinitz (`steinitz-*`)

- Source record: http://cplorg.contentdm.oclc.org/cdm/ref/collection/p4014coll20/id/10128
- Downloaded from: https://commons.wikimedia.org/wiki/File:Steinitz,_William-4_-_DPLA_-_9eeab9ac335135c24b69ab7e36fc5354.jpg (SHA-1 `3bc08be61fc578084449ea5c2151410a9fd3bfe1`)
- Title in the record: Steinitz, William #4. Author as stated: Schumann, Fritz. Handwritten on the mount: "Wilhelm Steinitz, 1896".

### Emanuel Lasker (`lasker-*`)

- Source record: http://cplorg.contentdm.oclc.org/cdm/ref/collection/p4014coll20/id/35391
- Downloaded from: https://commons.wikimedia.org/wiki/File:Lasker,_Emanuel_-3_-_DPLA_-_f013f46242be9148b0dc1480aa6b1455.jpg (SHA-1 `3c662a6e853eb969f1295dd78624148bcce668b8`)
- Title in the record: Lasker, Emanuel #3. Printed on the mount: "Fritz Schumann's Nachfolger, Nürnberg, Lauferthorgraben 21".

### José Raúl Capablanca (`capablanca-*`)

- Source page: https://www.loc.gov/pictures/item/2016866175/
- Downloaded from: https://tile.loc.gov/storage-services/master/pnp/hec/05400/05490a.tif (SHA-1 `b5bd9ed9edccf60b75b046e73d85ea6cf278b585`)
- Library of Congress, Prints and Photographs Division, Harris & Ewing Collection. LCCN 2016866175, digital ID hec.05490.
- Rights as stated: "No known restrictions on publication. For more information, see Harris & Ewing Photographs - Rights and Restrictions Information https://www.loc.gov/rr/print/res/140_harr.html"

### Alexander Alekhine (`alekhine-*`)

- Source page: https://gallica.bnf.fr/ark:/12148/btv1b53076875m
- Catalogue record: https://catalogue.bnf.fr/ark:/12148/cb437774997
- Downloaded from: https://commons.wikimedia.org/wiki/File:Alekhin_(i.e._Alexandre_Alekhine),_champion_d%27%C3%A9checs_-_btv1b53076875m.jpg (SHA-1 `df0c065e3112ef671db90a7c3cc6cd15910c5845`)
- Title: Alekhin [i.e. Alexandre Alekhine], champion d'échecs : [photographie de presse] / [Agence Rol]. Reference: Rol, 72858.

## Processing

Two steps were applied to every picture. No step used an AI model, sharpening, blur or noise reduction.

1. **Master and 4:5 crop.**
    - Converted to grayscale from luma, with no colour toning.
    - Margins, mounts and plate edges cut off.
    - Small isolated dust specks on plain areas replaced. Hair, beards, cloth and eyes were left alone.
    - Black and white points set from the picture's own range, then one gamma so the faces match in brightness. Whites stop below 100 % so the pictures do not glare on the dark page.
    - Cropped to 4:5 at 1200 x 1500, with the head at half the frame height.
    - Morphy only: one fold line across the sheet removed outside the hair, and the crop enlarged 1.45x with Lanczos resampling, because the best file is 1832 x 2495.
    - Anderssen only: the corner of the printer's imprint removed from the crop.
2. **Web files.**
    - The 4:5 crop reduced to 400 x 500 and 200 x 250 with Lanczos resampling (Pillow 12.3).
    - Saved as AVIF (quality 64) and WebP (quality 84).

## Open points

1. The three Cleveland Public Library items are stated as public domain in the United States only. Lasker and Steinitz are German studio photographs and the Anderssen print carries a Leipzig imprint. Their status in Germany is not confirmed, because no record gives the author's year of death.
2. The Library of Congress page and the Gallica page did not open for an automated request. The Capablanca file came from the Library of Congress file server. The Alekhine file and both record texts came from the Wikimedia Commons copies of those records. A person should open the two source pages once and confirm the rights line.
