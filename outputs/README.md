# Ashish Negi portfolio
The home, About and Work pages load lossless WebP copies of the original PNGs. When replacing an image, regenerate the matching WebP at the same dimensions, preserving transparency and color profiles. Only the WebP copies ship in the production build.


Run npm ci and npm run dev using Node 22.12+ or 24. Run npm run build to produce the static dist directory.

The hero follows Figma frame 734:4 at 1920 × 920. Below 951px the elements stack. The hero uses the original portrait.png. The shader matches device pixel density up to 2560 pixels per side. Headings are editable text in main.jsx. Romena Medium sets “Design with”, Romena SemiBold sets the name, and Housttely Signature sets “Intent”. Arial is used for the other hero text. Friendlist is registered in style.css for future use. The fonts folder includes demo files. Check web embedding and distribution rights before public deployment. About opens #about. Switch between #about and #skills on the same page and select the portrait to return home. The two views match frames 769:13 and 769:39. Work opens work.html, and Connect opens the visitor's email app.

The separate Work page follows frame 411:5. Deploy both index.html and work.html from dist alongside the assets directory. The standalone Preview.html uses #work to switch pages offline. Work.jsx contains four projects with local 2× Figma exports and Arial labels and external project links. Scroll, drag, swipe or use the arrow keys to loop through the projects. The top index selects projects directly. The half-circle switches between light and dark themes, and the name returns to the home page.
The portrait uses ripple.js to bend a horizontal band of pixels in the direction of each swipe. A damped wave settles as the pointer slows. WebGL and the Canvas fallback share the same displacement field. Breeze.jsx and wind.js coordinate the petals and hair movement.


FilmGrain.jsx generates monochrome film grain on the homepage at 24 frames per second. The WebGL fragment shader combines fine and coarse noise. Browsers without WebGL regenerate grain in Canvas 2D. The effect pauses in hidden tabs. Adjust .film-grain opacity in style.css to change its intensity.
