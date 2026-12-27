/**
 * Hero play: Vee asks the visitor to try the viewer on him, one thing at a
 * time (spin, zoom, auto-rotate, change colour, open a hotspot, change the
 * lighting, play an animation), waits
 * until they do it, then says what it means for their own products.
 *
 * Markup: `.heroTour.heroPlay > .htStage > model-viewer`. Wording and settings:
 * window.bplHeroPlay (play-config.js). Styles: hero-tour.css + hero-play.css.
 * Voice starts with the visitor's click on "Let's play"; recorded lines come
 * from audio/voice.json (build-voice.mjs), else the browser's own speech.
 */
( function () {
	'use strict';

	var cfg = window.bplHeroPlay || {};
	var TASKS = cfg.tasks || [];

	function el( tag, cls, html ) {
		var n = document.createElement( tag );
		if ( cls ) n.className = cls;
		if ( html ) n.innerHTML = html;
		return n;
	}
	function hex( h ) {
		var n = parseInt( h.slice( 1 ), 16 );
		return [ n >> 16 & 255, n >> 8 & 255, n & 255 ].map( function ( c ) {
			c /= 255;
			return c <= 0.04045 ? c / 12.92 : Math.pow( ( c + 0.055 ) / 1.055, 2.4 );
		} ).concat( 1 );
	}
	function track( action, detail ) {
		var data = { event: 'bpl_hero_play', action: action, task: detail };
		( window.dataLayer = window.dataLayer || [] ).push( data );
		try { document.dispatchEvent( new CustomEvent( 'bpl:play', { detail: data } ) ); } catch ( e ) {}
	}

	function init( root ) {
		var stage = root.querySelector( '.htStage' );
		var mv = root.querySelector( 'model-viewer' );
		if ( ! stage || ! mv || root.hpReady ) return;
		root.hpReady = true;

		var HOME = mv.getAttribute( 'camera-orbit' ) || '18deg 80deg 105%';
		var state = {
			phase: 'load',      // load, welcome, ask, done, finish
			i: -1,
			t: 0,               // ms in the current phase
			nudged: false,
			spin: 0, theta: null, radius: null,
			loaded: false,
			done: [],
		};

		/* ---------- DOM ---------- */
		var hint = el( 'div', 'hpHint' );
		hint.setAttribute( 'aria-hidden', 'true' );
		stage.appendChild( hint );

		var pins = ( cfg.pins || [] ).map( function ( p, i ) {
			var b = el( 'button', 'htPin' + ( p.below ? ' isBelow' : '' ) + ( p.left ? ' isLeft' : '' ),
				'<span class="htPinCard"><b>' + p.title + '</b><small>' + p.note + '</small></span>' );
			b.type = 'button';
			b.slot = 'hotspot-hp' + i;
			b.dataset.position = p.pos;
			b.dataset.normal = p.normal;
			b.setAttribute( 'aria-label', p.title );
			b.tabIndex = -1;
			b.addEventListener( 'click', function () {
				var open = ! b.classList.contains( 'isOpen' );
				pins.forEach( function ( x ) { x.classList.remove( 'isOpen' ); } );
				b.classList.toggle( 'isOpen', open );
				finishTask( 'pins' );
			} );
			mv.appendChild( b );
			return b;
		} );

		var bubble = el( 'div', 'htBubble' );
		bubble.innerHTML =
			'<div class="htSay" aria-live="polite">' +
				'<p class="htMeta"><span class="htCount"></span><span class="htPro" hidden>PRO</span><span class="hpYay" hidden>Done</span></p>' +
				'<p class="htTitle"></p>' +
				'<p class="htText"></p>' +
			'</div>' +
			'<div class="hpControls" hidden></div>' +
			'<div class="htActions" hidden></div>' +
			'<div class="htFoot">' +
				'<ol class="hpSteps" aria-label="Things to try"></ol>' +
				'<button type="button" class="hpSkip" hidden>Skip</button>' +
				'<button type="button" class="htBtn htSound" aria-pressed="false" aria-label="Turn the voice on">' +
					'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path class="htWave" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="htMute" d="M15.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
				'</button>' +
				'<button type="button" class="htBtn htRobot" aria-pressed="false" aria-label="Robot voice" title="Robot voice">' +
					'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="2.6" r="1.4" fill="currentColor"/><rect x="4.5" y="6.5" width="15" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9.2" cy="11.6" r="1.5" fill="currentColor"/><circle cx="14.8" cy="11.6" r="1.5" fill="currentColor"/><path d="M9.5 15.3h5M2.5 11v3.5M21.5 11v3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
				'</button>' +
			'</div>';
		bubble.hidden = true;
		root.appendChild( bubble );

		var $ = function ( s ) { return bubble.querySelector( s ); };
		var steps = $( '.hpSteps' ), controls = $( '.hpControls' ), actions = $( '.htActions' );
		TASKS.forEach( function ( t ) {
			var li = el( 'li', '', '<i></i>' );
			li.title = t.ask.title;
			steps.appendChild( li );
		} );

		/* ---------- voice ---------- */
		var voice = { on: false, busy: false, token: 0, audio: null, files: null, robot: false };
		try { voice.robot = localStorage.getItem( 'bplHeroPlayVoice' ) === 'robot'; } catch ( e ) {}

		function robotChain() {
			if ( voice.fx !== undefined ) return voice.fx;
			var AC = window.AudioContext || window.webkitAudioContext;
			if ( ! AC ) return ( voice.fx = null );
			var ctx = new AC(), input = ctx.createGain(), ring = ctx.createGain(), hum = ctx.createOscillator(),
				dry = ctx.createGain(), band = ctx.createBiquadFilter(), echo = ctx.createDelay( 0.05 ), back = ctx.createGain(), out = ctx.createGain();
			hum.frequency.value = 52; ring.gain.value = 0; hum.connect( ring.gain ); hum.start();
			dry.gain.value = 0.28;
			band.type = 'bandpass'; band.frequency.value = 1500; band.Q.value = 0.5;
			echo.delayTime.value = 0.011; back.gain.value = 0.42;
			out.gain.value = 1.7;
			input.connect( ring ); input.connect( dry ); ring.connect( band ); dry.connect( band );
			band.connect( out ); band.connect( echo ); echo.connect( back ); back.connect( echo ); echo.connect( out );
			out.connect( ctx.destination );
			return ( voice.fx = { ctx: ctx, input: input } );
		}
		if ( cfg.voice && window.fetch ) {
			fetch( cfg.voice + 'voice.json' )
				.then( function ( r ) { return r.ok ? r.json() : null; } )
				.then( function ( map ) { voice.files = map; } )
				.catch( function () {} );
		}
		function hush() {
			voice.token++;
			voice.busy = false;
			if ( voice.audio ) { voice.audio.pause(); voice.audio = null; }
			if ( window.speechSynthesis ) window.speechSynthesis.cancel();
		}
		function speak( id ) {
			hush();
			voice.last = id;
			if ( ! voice.on ) return;
			var token = voice.token;
			var done = function () { if ( token === voice.token ) voice.busy = false; };
			var file = voice.files && voice.files[ id ];
			if ( file ) {
				var a = new Audio( cfg.voice + file );
				var fx = voice.robot && robotChain();
				if ( fx ) { fx.ctx.resume(); fx.ctx.createMediaElementSource( a ).connect( fx.input ); }
				voice.audio = a;
				voice.busy = true;
				a.onended = a.onerror = done;
				var started = a.play();
				if ( started && started.catch ) started.catch( function () { if ( token === voice.token ) setSound( false ); } );
				return;
			}
			var text = cfg.lines && cfg.lines[ id ];
			if ( ! text || cfg.voiceFallback === false || ! window.speechSynthesis || ! window.SpeechSynthesisUtterance ) return;
			var u = new SpeechSynthesisUtterance( text );
			u.lang = 'en-US';
			u.rate = voice.robot ? 0.9 : 1.04;
			u.pitch = voice.robot ? 0.1 : 1.15;
			u.onend = u.onerror = done;
			voice.busy = true;
			window.speechSynthesis.speak( u );
		}
		function setSound( on ) {
			voice.on = on;
			var b = $( '.htSound' );
			b.classList.toggle( 'isOn', on );
			b.setAttribute( 'aria-pressed', on ? 'true' : 'false' );
			b.setAttribute( 'aria-label', on ? 'Turn the voice off' : 'Turn the voice on' );
			if ( ! on ) hush();
		}
		function setRobot( on ) {
			voice.robot = on;
			var b = $( '.htRobot' );
			b.classList.toggle( 'isOn', on );
			b.setAttribute( 'aria-pressed', on ? 'true' : 'false' );
			try { localStorage.setItem( 'bplHeroPlayVoice', on ? 'robot' : 'natural' ); } catch ( e ) {}
		}

		/* ---------- the model ---------- */
		var own = null;
		function colour( n ) {
			var mats = mv.model && mv.model.materials || [];
			for ( var i = 0; i < mats.length; i++ ) {
				if ( mats[ i ].name !== 'Main' ) continue;
				var pbr = mats[ i ].pbrMetallicRoughness;
				if ( ! own ) own = pbr.baseColorFactor.slice();
				pbr.setBaseColorFactor( n ? hex( cfg.colours[ n ].hex ) : own );
			}
			state.colour = n;
			[].forEach.call( controls.querySelectorAll( '[data-c]' ), function ( s ) {
				s.classList.toggle( 'isOn', +s.dataset.c === n );
			} );
		}
		function clip( name, loop ) {
			if ( ! state.loaded || ! name ) return;
			if ( ( mv.availableAnimations || [] ).indexOf( name ) < 0 ) name = 'Idle';
			mv.animationName = name;
			mv.play( { repetitions: loop ? Infinity : 1 } );
		}
		mv.addEventListener( 'finished', function () {
			if ( mv.animationName !== 'Idle' ) clip( 'Idle', true );
		} );
		// Back to the opening view. Zooming also narrows the lens, so that is reset too.
		function home() {
			mv.cameraOrbit = HOME;
			mv.fieldOfView = 'auto';
			// Auto-rotate turns the model itself, so face him forward again.
			if ( mv.resetTurntableRotation ) mv.resetTurntableRotation( 0 );
		}
		function light( n ) {
			var l = ( cfg.lights || [] )[ n ] || { exposure: 1.05 };
			state.light = n;
			mv.exposure = l.exposure;
			root.classList.toggle( 'hpNight', !! l.night );
			[].forEach.call( controls.querySelectorAll( '[data-l]' ), function ( b ) {
				b.classList.toggle( 'isOn', +b.dataset.l === n );
			} );
		}
		function zoomBy( k ) {
			var o = mv.getCameraOrbit();
			mv.cameraOrbit = o.theta + 'rad ' + o.phi + 'rad ' + ( o.radius * k ) + 'm';
		}

		// What the visitor does with the camera decides the spin and zoom tasks.
		mv.addEventListener( 'camera-change', function ( e ) {
			if ( state.phase !== 'ask' || ! e.detail || e.detail.source !== 'user-interaction' ) return;
			var o = mv.getCameraOrbit(), type = TASKS[ state.i ].type;
			state.t = Math.min( state.t, 4000 );     // they are trying: hold the nudge back
			var fov = mv.getFieldOfView();
			if ( state.theta === null ) { state.theta = o.theta; state.radius = o.radius; state.fov = fov; return; }
			if ( type === 'spin' ) {
				state.spin += Math.abs( o.theta - state.theta );
				state.theta = o.theta;
				if ( state.spin >= 1.2 ) finishTask( 'spin' );      // about 70 degrees
			}
			if ( type === 'zoom' && ( Math.abs( o.radius / state.radius - 1 ) >= 0.12 || Math.abs( fov / state.fov - 1 ) >= 0.12 ) ) finishTask( 'zoom' );
		} );

		/* ---------- rendering ---------- */
		function say( data, opts ) {
			opts = opts || {};
			var isTask = state.i >= 0 && state.i < TASKS.length && state.phase !== 'finish';
			$( '.htMeta' ).hidden = ! isTask;
			$( '.htCount' ).textContent = isTask ? 'Try ' + ( state.i + 1 ) + ' of ' + TASKS.length : '';
			$( '.htPro' ).hidden = ! ( isTask && TASKS[ state.i ].pro );
			$( '.hpYay' ).hidden = state.phase !== 'done';
			$( '.htTitle' ).textContent = data.title;
			$( '.htText' ).textContent = data.text;
			[].forEach.call( steps.children, function ( li, n ) {
				li.className = state.done[ n ] ? 'isDone' : n === state.i && isTask ? 'isNow' : '';
			} );
			if ( ! opts.keep ) {
				bubble.classList.remove( 'isSwap' );
				void bubble.offsetWidth;
				bubble.classList.add( 'isSwap' );
			}
		}

		function button( cls, label, fn ) {
			var b = el( 'button', cls, label );
			b.type = 'button';
			b.addEventListener( 'click', fn );
			return b;
		}

		function showControls( type ) {
			controls.innerHTML = '';
			hint.className = 'hpHint';
			if ( type === 'spin' ) hint.className = 'hpHint isDrag';
			if ( type === 'zoom' ) {
				controls.appendChild( button( 'hpKey', '<b>+</b> Zoom in', function () { zoomBy( 0.72 ); finishTask( 'zoom' ); } ) );
				controls.appendChild( button( 'hpKey', '<b>&minus;</b> Zoom out', function () { zoomBy( 1.3 ); finishTask( 'zoom' ); } ) );
			}
			if ( type === 'colour' ) {
				( cfg.colours || [] ).forEach( function ( c, n ) {
					var b = button( 'hpSwatch', '<i style="background:' + c.hex + '"></i>' + c.name, function () {
						colour( n );
						if ( n !== 0 ) finishTask( 'colour' );
					} );
					b.dataset.c = n;
					controls.appendChild( b );
				} );
				colour( state.colour || 0 );
			}
			if ( type === 'auto' ) {
				var sw = button( 'hpKey hpSwitch', '<i></i>Auto-rotate', function () {
					mv.autoRotate = ! mv.autoRotate;
					sw.classList.toggle( 'isOn', mv.autoRotate );
					sw.setAttribute( 'aria-pressed', mv.autoRotate ? 'true' : 'false' );
					if ( mv.autoRotate ) finishTask( 'auto' );
				} );
				sw.setAttribute( 'aria-pressed', 'false' );
				controls.appendChild( sw );
			}
			if ( type === 'light' ) {
				( cfg.lights || [] ).forEach( function ( l, n ) {
					var b = button( 'hpKey', l.label, function () {
						light( n );
						if ( n !== 0 ) finishTask( 'light' );
					} );
					b.dataset.l = n;
					controls.appendChild( b );
				} );
				light( state.light || 0 );
			}
			if ( type === 'move' ) {
				( cfg.moves || [] ).forEach( function ( m ) {
					controls.appendChild( button( 'hpKey', m.label, function () {
						clip( m.clip, false );
						finishTask( 'move' );
					} ) );
				} );
			}
			controls.hidden = ! controls.children.length;
			root.classList.toggle( 'hpPinsOn', type === 'pins' );
			pins.forEach( function ( p ) { p.tabIndex = type === 'pins' ? 0 : -1; if ( type !== 'pins' ) p.classList.remove( 'isOpen' ); } );
		}

		/* ---------- the flow ---------- */
		function welcome() {
			state.phase = 'welcome';
			state.i = -1;
			state.done = [];
			colour( 0 );
			light( 0 );
			mv.autoRotate = false;
			home();
			bubble.hidden = false;
			root.classList.remove( 'htDone' );
			say( cfg.welcome );
			showControls( '' );
			$( '.hpSkip' ).hidden = true;
			actions.hidden = false;
			actions.innerHTML = '';
			actions.appendChild( button( 'htCta', "Let's play", function () { setSound( true ); ask( 0 ); track( 'start', 'sound' ); } ) );
			actions.appendChild( button( 'htCta htGhost', 'Play without sound', function () { setSound( false ); ask( 0 ); track( 'start', 'silent' ); } ) );
			clip( 'Wave', false );
		}

		function ask( i ) {
			if ( i >= TASKS.length ) return finish();
			var task = TASKS[ i ];
			state.phase = 'ask';
			state.i = i;
			state.t = 0;
			state.nudged = false;
			state.spin = 0;
			state.theta = state.radius = null;
			actions.hidden = true;
			$( '.hpSkip' ).hidden = false;
			mv.autoRotate = false;
			home();
			say( task.ask );
			showControls( task.type );
			clip( 'Idle', true );
			speak( task.id + '-ask' );
			track( 'ask', task.id );
		}

		function finishTask( type ) {
			var task = TASKS[ state.i ];
			if ( state.phase !== 'ask' || ! task || task.type !== type ) return;
			state.phase = 'done';
			state.t = 0;
			state.done[ state.i ] = true;
			hint.className = 'hpHint';
			$( '.hpSkip' ).hidden = true;
			say( task.done );
			clip( task.done.clip, false );
			speak( task.id + '-done' );
			track( 'done', task.id );
		}

		function finish() {
			state.phase = 'finish';
			state.i = TASKS.length;
			showControls( '' );
			$( '.hpSkip' ).hidden = true;
			home();
			mv.autoRotate = false;
			root.classList.add( 'htDone' );
			say( cfg.finish );
			actions.hidden = false;
			actions.innerHTML =
				'<a class="htCta" href="' + ( cfg.pricingUrl || '#pricing' ) + '">See Pro pricing</a>' +
				'<a class="htCta htGhost" href="' + ( cfg.freeUrl || '#' ) + '">Start free</a>';
			if ( mv.canActivateAR ) actions.appendChild( button( 'htCta htGhost', 'See me in your room', function () { mv.activateAR(); track( 'ar' ); } ) );
			actions.appendChild( button( 'htCta htGhost', 'Play again', function () { welcome(); ask( 0 ); track( 'replay' ); } ) );
			clip( 'Dance', true );
			speak( 'finish' );
			track( 'finish' );
		}

		var last = 0;
		function tick( now ) {
			var dt = last ? Math.min( now - last, 250 ) : 0;
			last = now;
			if ( ! document.hidden ) {
				state.t += dt;
				// Nothing tried yet: Vee waves and asks again, once.
				if ( state.phase === 'ask' && ! state.nudged && state.t >= 11000 && ! voice.busy ) {
					state.nudged = true;
					$( '.htText' ).textContent = cfg.nudge.text + ' ' + TASKS[ state.i ].ask.text;
					clip( 'Wave', false );
					speak( 'nudge' );
				}
				// Praise has been read: on to the next thing.
				if ( state.phase === 'done' && state.t >= 3200 && ( ! voice.busy || state.t >= 12000 ) ) ask( state.i + 1 );
			}
			requestAnimationFrame( tick );
		}
		requestAnimationFrame( tick );

		/* ---------- controls ---------- */
		$( '.hpSkip' ).addEventListener( 'click', function () {
			if ( state.phase !== 'ask' ) return;
			track( 'skip', TASKS[ state.i ].id );
			hush();
			ask( state.i + 1 );
		} );
		$( '.htSound' ).addEventListener( 'click', function () {
			setSound( ! voice.on );
			if ( voice.on && voice.last ) speak( voice.last );
		} );
		$( '.htRobot' ).addEventListener( 'click', function () {
			setRobot( ! voice.robot );
			setSound( true );
			if ( voice.last ) speak( voice.last );
		} );
		setRobot( voice.robot );

		function begin() {
			if ( state.loaded ) return;
			state.loaded = true;
			root.classList.add( 'htLoaded' );
			welcome();
		}
		mv.addEventListener( 'load', begin );
		if ( mv.loaded ) begin();
	}

	function boot() {
		[].forEach.call( document.querySelectorAll( '.heroPlay' ), init );
	}
	if ( document.readyState === 'loading' ) document.addEventListener( 'DOMContentLoaded', boot );
	else boot();
} )();
