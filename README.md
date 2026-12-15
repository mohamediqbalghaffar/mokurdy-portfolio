# mokurdy: Mohammed Iqbal Ghaffar's portfolio

**Live:** [mokurdy.vercel.app](https://mokurdy.vercel.app)

The portfolio of Mohammed Iqbal Ghaffar, deputy administrative manager at HTS-HQ in Sulaimaniyah and builder of four shipped systems. The design idea is *paper to system*: a three.js scene of paper sheets follows the scroll and turns into the products and the career route.

## What is on the site

| Page | What it holds |
| --- | --- |
| `/` | A six-chapter scroll story (Loose, Sorted, Shipped, Routed, Filed, Signed), then the full sections: Work, Journey, Credentials, Contact |
| `/work/tracking-approvals` | Case study: correspondence and SLA tracking |
| `/work/charity-ngo-web` | Case study: humanitarian aid platform with a GIS map |
| `/work/crm-warehouse-erp` | Case study: Kurdish and English retail ERP |
| `/work/habakam` | Case study: Android medication reminders in Sorani Kurdish |
| `/404` | Served for any missing address |

### The scroll story

| Chapter | What the sheets do |
| --- | --- |
| 01 Loose | Drift in a slow cloud. A lens of order follows the pointer and snaps nearby sheets into a grid. |
| 02 Sorted | Land flat on the desk in a grid, grouped by colour. |
| 03 Shipped | About a hundred sheets tile into three browser windows and a phone, then flip to show the real product screens. Scrolling, the tabs or a click on a device selects a system. |
| 04 Routed | A route draws across the floor through six stations, from school in 2015 to HTS-HQ now. |
| 05 Filed | Stand in five card drawers. |
| 06 Signed | Close into one bundle; a single letter turns to the reader. |

Scroll position is the only timeline, and selecting a system or a station scrolls to it, so selection and scroll can never disagree.

## How it is built

Plain static files: no framework and no build step.

```
index.html                  home page: story stage and sections
work/*.html                 four case studies
404.html                    not-found page
assets/css/site.css         design tokens and every component
assets/js/scene.js          the three.js story (three r128 from cdnjs)
assets/js/site.js           night desk switch, clock, copy buttons, phone menu, certificate viewer
assets/images/work/         product screenshots at 960 and 1440 px
assets/certificates/        certificate scans; web/ holds smaller copies of the photographed ones
assets/Mohammed_Iqbal_CV.pdf
vercel.json                 clean URLs and cache headers
```

**Design tokens.** Seven colours (`paper`, `sheet`, `ink`, `ink-soft`, `rule`, `carbon`, `stamp`) defined for day and night, Bricolage Grotesque for display, IBM Plex Sans and Mono for text, and IBM Plex Sans Arabic for Kurdish and Arabic. The root font size follows the screen width, so type and spacing scale from phones to large monitors.

**Fallbacks.** With reduced motion turned on, the idle drift and flight arcs stop. Without WebGL or without JavaScript, the six chapters show as ordinary sections. The certificate View buttons are plain links to the scans when scripts are off.

## Editing content

- **Text on the home page and case studies** lives in the HTML files. Facts follow the Master CV and the certificate scans.
- **Certificates** are the rows in the `#credentials` section of `index.html`. Each row's `data-src`, `data-pdf`, `data-title`, `data-issuer` and `data-date` feed the viewer.
- **Journey stations** in the 3D route are the `STN` list in `assets/js/scene.js` and the matching `.stop` and `.tag3d` elements in `index.html`. Keep the three in the same order.
- **Cache busting.** CSS and JS are referenced with `?v=5.0`. Raise the number when you change those files.

## Run it locally

Clean URLs such as `/work/habakam` need a server that supports them:

```bash
npx serve .
```

Python's built-in server works too, but then open case studies with their `.html` ending:

```bash
python3 -m http.server 3000
```

## Deploy

The site deploys to Vercel as static files. `vercel.json` turns on clean URLs and sets long cache lifetimes for images and certificates.

```bash
npx vercel --prod
```
