/**
 * Wording and settings for the "play with Vee" hero. Also read by build-voice.mjs.
 * Each task has what Vee asks for (`ask`) and what he says once the visitor has done it (`done`).
 */
( function () {
	var cfg = window.bplHeroPlay = {
		pricingUrl: 'https://bplugins.com/products/3d-viewer/pricing/',
		freeUrl: 'https://wordpress.org/plugins/3d-viewer/',
		voice: 'audio/',
		// The first colour is the model's own.
		colours: [
			{ name: 'Blue', hex: '#146ef5' },
			{ name: 'Orange', hex: '#ff7a00' },
			{ name: 'Green', hex: '#12a150' },
			{ name: 'Pink', hex: '#e6399b' },
		],
		pins: [
			{ pos: '0.23m 1.385m 0.29m', normal: '0 0 1', title: 'My visor', note: 'Secret: I blink, and sometimes I wink.', below: true },
			{ pos: '0.085m 0.8m 0.2m', normal: '0 0 1', title: 'My badge', note: 'Secret: this little cube glows.', below: true },
		],
		welcome: {
			title: "Hi, I'm Vee. I'm a real 3D model.",
			text: "Don't just watch me, play with me! I'll show you what your customers can do with 3D Viewer.",
		},
		nudge: { text: "I'm waiting! Go on, give it a try." },
		tasks: [
			{
				id: 'spin', type: 'spin',
				ask: { title: 'Spin me around', text: 'Drag me left or right. I want to show you my back.' },
				done: { title: 'Whee! Nice spin.', text: 'Your customers can check every side of a product, just like that.', clip: 'ThumbsUp' },
			},
			{
				id: 'zoom', type: 'zoom',
				ask: { title: 'Now come closer', text: 'Scroll or pinch on me to zoom in, or press the plus button.' },
				done: { title: 'Hello up close!', text: 'Shoppers zoom into the small details that photos miss.', clip: 'Yes' },
			},
			{
				id: 'auto', type: 'auto',
				ask: { title: 'Let me spin by myself', text: 'Dragging me makes me dizzy! Switch on auto-rotate below.' },
				done: { title: 'Look, no hands!', text: 'Auto-rotate shows off a product while the shopper just watches.' },
			},
			{
				id: 'colour', type: 'colour', pro: true,
				ask: { title: 'Change my colour', text: 'Click a colour below. Go on, I look great in orange.' },
				done: { title: 'Ooh, I like it!', text: 'That is a product variant: one model, as many colours as you sell.', clip: 'ThumbsUp' },
			},
			{
				id: 'pins', type: 'pins', pro: true,
				ask: { title: 'Find my secrets', text: 'I have two blinking dots on me. Tap one of them.' },
				done: { title: 'You found a hotspot!', text: 'Use hotspots to explain a feature right where it is on the product.', clip: 'Yes' },
			},
			{
				id: 'light', type: 'light',
				ask: { title: 'Change my lighting', text: 'Try Bright or Night below. My eyes glow in the dark!' },
				done: { title: 'Now that is a mood.', text: 'Set the lighting and exposure so every product looks its best.', clip: 'ThumbsUp' },
			},
			{
				id: 'move', type: 'move',
				ask: { title: 'Make me move', text: "Pick a move and I'll do it: wave, jump or dance." },
				done: { title: 'Ta-da!', text: 'Animated models play right inside the viewer.' },
			},
		],
		// exposure is the viewer's own setting; `night` also darkens the stage behind him.
		lights: [ { label: 'Studio', exposure: 1.05 }, { label: 'Bright', exposure: 1.7 }, { label: 'Night', exposure: 0.42, night: true } ],
		moves: [ { label: 'Wave', clip: 'Wave' }, { label: 'Jump', clip: 'Jump' }, { label: 'Dance', clip: 'Dance' } ],
		finish: {
			title: 'You just used 3D Viewer!',
			text: 'Your customers can do all of this with your products. Spin, zoom, auto-rotate, lighting, colours and hotspots work on any 3D model, even one that is not animated.',
		},
	};

	function spoken( d ) { return d.say || d.title + ' ' + d.text; }
	var lines = { welcome: spoken( cfg.welcome ), nudge: cfg.nudge.text, finish: spoken( cfg.finish ) };
	cfg.tasks.forEach( function ( t ) {
		lines[ t.id + '-ask' ] = spoken( t.ask );
		lines[ t.id + '-done' ] = spoken( t.done );
	} );
	cfg.lines = lines;
} )();
