// STEP 1: Initialize the Leaflet map centred on Toronto
const map = L.map('map').setView([43.70, -79.40], 11);


// STEP 2: Add an OpenStreetMap basemap, at zoom level 19. Assign a CSS class to the basemap tiles so they can be styled independently. Add it to map
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    className: 'library-basemap'
}).addTo(map);


// Clear nearby Bike Share results when clicking elsewhere on the map
map.on('click', function() {
    
     nearbyBikeLayer.clearLayers();

    document.getElementById('bikeShareResult').innerHTML = '';
});

 // Store all library coordinates for distance calculations
let libraryLocations = [];

// Store the user's location marker and distance line
let userMarker = null;
let nearestLine = null;

// Store the highlighted nearest library marker
let nearestMarker = null;

// Store route start, destination and displayed route
let routeStart = null;
let routeDestination = null;
let routeLayer = null;
let routeRequestId = 0;

// Define custom book icons (SVG files) for the library locations
const closedBook = L.icon({
    iconUrl: 'icons/book-closed.svg',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -10]
});

// Open book is slightly larger for emphasis
const openBook = L.icon({
    iconUrl: 'icons/book-open.svg',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15]
});

// STEP 3: Load the Toronto Public Library GeoJSON file using asynchronous fetch request. 
fetch('tpl-branch-general-information - 4326.geojson')
    .then(response => {
        if (!response.ok) {
            throw new Error('Could not load library data');
        }
        return response.json();
    })

    .then(data => {

// STEP 4: Display library locations as circle markers, filtering out records without coordinates. 
const libraryLayer = L.geoJSON(data, {

            // Exclude records without geographic coordinates
            filter: function(feature) {
                return feature.geometry !== null;
            },

            // Display each library as a closed book icon
            pointToLayer: function(feature, latlng) {
                return L.marker(latlng, {
                    icon: closedBook
                });
            },

// STEP 5: Add a popup and click interaction to each library
onEachFeature: function(feature, layer) {

    const properties = feature.properties;

 // Handle both Point and MultiPoint GeoJSON geometry

 if (feature.geometry.type === 'MultiPoint') {

     layer.eachLayer(function(marker) {
         libraryLocations.push({
             name: properties.BranchName,
             location: marker.getLatLng(),
             marker: marker
         });
     });

 } else if (feature.geometry.type === 'Point') {

     libraryLocations.push({
         name: properties.BranchName,
         location: layer.getLatLng(),
         marker: layer
     });

 }

    // Create popup content using GeoJSON attributes (Branch Name, Address, Neighbourhood)
    const popupContent = `
        <strong>${properties.BranchName}</strong>
        <p>${properties.Address}</p>
        <p>Neighbourhood: ${properties.NBHDName}</p>
    `;

    layer.bindPopup(popupContent);

// Change the book icon when its popup opens
layer.on('popupopen', function(event) {
    const marker = event.sourceTarget;

    if (marker.setIcon) {
        marker.setIcon(openBook);
    }
});

// Restore the closed book when its popup closes
layer.on('popupclose', function(event) {
    const marker = event.sourceTarget;

    if (marker.setIcon) {
        marker.setIcon(closedBook);
    }
});

// STEP 6: Identify nearby Bike Share stations when a library is selected
layer.on('click', function(event) {

    // Get the coordinates of the selected library
    const libraryLocation = event.latlng;

    // Perform spatial proximity analysis
    findNearbyBikeStations(libraryLocation);

});
}

        }).addTo(map);

        // Adjust the map to show all library locations
        map.fitBounds(libraryLayer.getBounds());

    })

    // Report errors if the GeoJSON cannot be loaded
    .catch(error => {
        console.error('Error loading libraries:', error);
    });

// STEP 7: Find the closest library to a given location
// This resusable function works with both GPS and manually selected locations

function findClosestLibrary(userLocation) {

    const result = document.getElementById('nearestResult');

    // Make sure the library data has finished loading
    if (libraryLocations.length === 0) {
        result.textContent = 'Library data is not available yet.';
        return;
    }

    // Remove the previous location marker and connecting line
    if (userMarker) {
        map.removeLayer(userMarker);
    }

    if (nearestLine) {
        map.removeLayer(nearestLine);
    }

    // Restore the previous nearest library's closed book icon
    if (nearestMarker) {
        nearestMarker.setIcon(closedBook);
}

    // Display the selected location as a blue marker
    userMarker = L.circleMarker(userLocation, {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: '#3478ce',
        fillOpacity: 1,
        bubblingMouseEvents: false
    }).addTo(map);

    userMarker.bindPopup('Selected location');

    // Start with an infinitely large minimum distance
    let minimumDistance = Infinity;
    let closestLibrary = null;

    // STEP 8: Calculate distance to every library
    libraryLocations.forEach(function(library) {

        // Calculate straight-line distance in metres
        const distance = userLocation.distanceTo(library.location);

        // Remember the closest library found so far
        if (distance < minimumDistance) {
            minimumDistance = distance;
            closestLibrary = library;
        }

    });

    // STEP 9: Highlight the nearest library using the open book icon
    nearestMarker = closestLibrary.marker;

    // Store coordinates for walking and cycling routes
    routeStart = userLocation;
    routeDestination = closestLibrary.location;

    // Invalidate any previous routing request
    routeRequestId++;

    // Remove any previous route
    if (routeLayer) {
        map.removeLayer(routeLayer);
        routeLayer = null;
    }

    document.getElementById('routeResult').textContent = '';

    // Enable the routing buttons
    document.getElementById('walkingRoute').disabled = false;
    document.getElementById('cyclingRoute').disabled = false;

    nearestMarker.openPopup();
    nearestMarker.setIcon(openBook);

    // Draw a dashed line connecting the two locations
    nearestLine = L.polyline([
        userLocation,
        closestLibrary.location
    ], {
        color: '#e88b2b',
        weight: 3,
        dashArray: '8, 6',
        interactive: false
    }).addTo(map);

    // Convert metres to kilometres and display the result
    const distanceKm = (minimumDistance / 1000).toFixed(2);

    result.textContent =
        `Nearest library: ${closestLibrary.name} (${distanceKm} km away, straight-line distance)`;

    // Zoom to show both locations
    map.fitBounds(nearestLine.getBounds(), {
        padding: [50, 50],
        maxZoom: 15
    });

}


// STEP 10: Find nearest library using browser geolocation

document.getElementById('findNearest').addEventListener('click', function() {

    const result = document.getElementById('nearestResult');

    // Exit manual selection mode if it is active
    manualMode = false;
    document.getElementById('map').classList.remove('selecting-location');

    // Check whether browser geolocation is supported
    if (!navigator.geolocation) {
        result.textContent = 'Geolocation is not supported by this browser.';
        return;
    }

    result.textContent = 'Finding your location...';

    // Request the user's location from the browser
    navigator.geolocation.getCurrentPosition(

        function(position) {

            const userLocation = L.latLng(
                position.coords.latitude,
                position.coords.longitude
            );

            // Reuse the nearest-library calculation
            findClosestLibrary(userLocation);
        },

        function(error) {
            result.textContent =
                'Unable to get your location. Try selecting a location manually.';

            console.error('Geolocation error:', error);
        }
    );

});


// STEP 11: Allow users to manually select a location, using a boolean variable

let manualMode = false;

document.getElementById('manualLocation').addEventListener('click', function() {

    // Activate manual location selection mode
    manualMode = true;

    document.getElementById('map').classList.add('selecting-location');

    document.getElementById('nearestResult').textContent =
        'Click anywhere on the map to select your location.';

});


// STEP 12: Use the next map click as the selected location (event.latlng)

map.on('click', function(event) {

    // Only run when manual selection mode is active
    if (!manualMode) {
        return;
    }

    // Turn off manual mode after selecting a location
    manualMode = false;

    document.getElementById('map').classList.remove('selecting-location');

    // Use the clicked coordinates for the distance calculation
    findClosestLibrary(event.latlng);

});

// STEP 13: Create a separate layer for Bike Share stations, but do not addTomap, as this can crowd the visual
const bikeShareLayer = L.layerGroup();

// Store station availability using station IDs
let bikeStationStatus = {};

// Store station locations for future proximity analysis
let bikeStations = [];

// STEP 14: Retrieve Bike Share Toronto station data
fetch('https://toronto.publicbikesystem.net/customer/gbfs/v3.0/gbfs.json')
    .then(response => {
        if (!response.ok) {
            throw new Error('Could not load Bike Share feed');
        }
        return response.json();
    })
    .then(data => {

        // Locate the station information feed
        const stationFeed = data.data.feeds.find(
            feed => feed.name === 'station_information'
        );

        // Locate the live station availability feed
        const statusFeed = data.data.feeds.find(
            feed => feed.name === 'station_status'
        );

        // Retrieve bicycle and dock availability
        loadBikeStationStatus(statusFeed.url);

        // Retrieve the station locations
        return fetch(stationFeed.url);
    })
    .then(response => {
        if (!response.ok) {
            throw new Error('Could not load stations');
        }
        return response.json();
    })
    .then(data => {

        // Store all Bike Share stations
        bikeStations = data.data.stations;

        console.log(bikeStations); 
    
    // Display each Bike Share station as a circle marker
    bikeStations.forEach(function(station) {

    const stationName = station.name[0].text;

    const marker = L.circleMarker(
        [station.lat, station.lon], {
            radius: 4,
            fillColor: '#c08130',
            color: '#ffffff',
            weight: 1,
            fillOpacity: 0.9
        }
    );

    // Generate current availability information when opening a popup
    marker.bindPopup(function() {
    return createBikePopup(station);
});

    marker.addTo(bikeShareLayer);
});
    })

    
    .catch(error => {
        console.error('Error loading Bike Share data:', error);
    });

// STEP 15: Allow users to toggle the Bike Share layer
L.control.layers(null, {
    "Bike Share Toronto": bikeShareLayer
}).addTo(map);

// STEP 16: Create a layer for highlighting nearby docking stations
const nearbyBikeLayer = L.layerGroup().addTo(map);

// STEP 17: Find the three closest Bike Share stations using Turf.js
function findNearbyBikeStations(libraryLocation) {

    // Remove previous analysis results
    nearbyBikeLayer.clearLayers();

    const result = document.getElementById('bikeShareResult');

    // Check that station data has loaded
    if (bikeStations.length === 0) {
        result.textContent = 'Bike Share data is not available yet.';
        return;
    }

    // Convert the selected library location into a Turf point
    const libraryPoint = turf.point([
        libraryLocation.lng,
        libraryLocation.lat
    ]);

    // Calculate the distance from the library to every station
    const stationDistances = bikeStations.map(function(station) {

        const stationPoint = turf.point([
            station.lon,
            station.lat
        ]);

        const distance = turf.distance(
            libraryPoint,
            stationPoint,
            { units: 'kilometers' }
        );

        return {
            station_id: station.station_id,
            name: station.name[0].text,
            lat: station.lat,
            lon: station.lon,
            distance: distance
        };
    });

    // Sort stations from closest to furthest using .sort
    stationDistances.sort((a, b) => a.distance - b.distance);

    // Select only the three closest stations using .slice
    const nearestStations = stationDistances.slice(0, 3);

    // Display the results
    result.innerHTML = '<strong>Nearest Bike Share stations</strong>';

    nearestStations.forEach(function(station) {

        const distanceMetres = Math.round(station.distance * 1000);

        // Add the station name and distance to the results
        const item = document.createElement('p');

        // Retrieve availability for the nearby station
        const status = bikeStationStatus[station.station_id];

        const docks = status
            ? (status.is_returning ? status.num_docks_available : 0)
            : 'Unknown';

        // Display distance and available docking spaces
        item.textContent =
            `${station.name} — ${distanceMetres} m | Available docks: ${docks ?? 'Unknown'}`;
                result.appendChild(item);

        // Highlight the station on the map
        L.circleMarker([station.lat, station.lon], {
            radius: 10,
            color: '#ffffff',
            weight: 2,
            fillColor: '#cf2e12',
            fillOpacity: 1
        })
        .bindPopup(`
            <strong>${station.name}</strong>
            <p>Distance from library: ${distanceMetres} m</p>
            <p>Available docks: ${docks ?? 'Unknown'}</p>
        `)
        .addTo(nearbyBikeLayer);
    });
}

// STEP 18: Retrieve and store live Bike Share availability
function loadBikeStationStatus(url) {

    fetch(url)
        .then(response => {
            if (!response.ok) {
                throw new Error('Could not load station status');
            }
            return response.json();
        })
        .then(data => {

            // Join station availability to station IDs
            const updatedStatus = {};

            data.data.stations.forEach(function(station) {
                updatedStatus[station.station_id] = station;
            });

            bikeStationStatus = updatedStatus;

            console.log('Bike Share availability updated');
        })
        .catch(error => {
            bikeStationStatus = {};
            console.error('Error loading station status:', error);
        });
}

// STEP 19: Generate popup content using live station availability
    function createBikePopup(station) {

    const stationName = station.name[0].text;

    // Match station information with station status
    const status = bikeStationStatus[station.station_id];

    const bikes = status
        ? (status.is_renting ? status.num_vehicles_available : 0)
        : 'Unknown';

    const docks = status
        ? (status.is_returning ? status.num_docks_available : 0)
        : 'Unknown';

    return `
        <strong>${stationName}</strong>
        <p>Available bikes: ${bikes ?? 'Unknown'}</p>
        <p>Available docks: ${docks ?? 'Unknown'}</p>
    `;
    }

// STEP 20: Add a metric scale bar to the map
L.control.scale({
    position: 'bottomleft',
    metric: true,
    imperial: false
}).addTo(map);

// STEP 21: Create a custom map legend
const legend = L.control({
    position: 'bottomright'
});

legend.onAdd = function() {

    const div = L.DomUtil.create('div', 'map-legend');

    div.innerHTML = `
        <strong>Legend</strong>

        <div>
            <img src="icons/book-closed.svg">
            Library
        </div>

        <div>
            <img src="icons/book-open.svg">
            Selected library
        </div>

        <div>
            <span class="legend-dot bike-station"></span>
            Bike Share station
        </div>

        <div>
            <span class="legend-dot nearby-station"></span>
            Nearby docking station
        </div>

        <div>
            <span class="legend-dot user-location"></span>
            Your location
        </div>

        <div>
            <span class="legend-line walking-route"></span>
            Walking route
        </div>

        <div>
            <span class="legend-line cycling-route"></span>
            Cycling route
        </div>
    `;

    // Prevent clicks on the legend from triggering map interactions
    L.DomEvent.disableClickPropagation(div);

    return div;
};

legend.addTo(map);

// STEP 23: Calculate walking or cycling routes using Valhalla
async function calculateRoute(mode) {

    if (!routeStart || !routeDestination) {
        return;
    }

    const result = document.getElementById('routeResult');
    const requestId = ++routeRequestId;

    result.textContent = 'Calculating route...';

    // Define the start, destination and transportation mode (costing)
    const request = {
        locations: [
            {
                lat: routeStart.lat,
                lon: routeStart.lng
            },
            {
                lat: routeDestination.lat,
                lon: routeDestination.lng
            }
        ],
            costing: mode,
            units: 'kilometers',
            format: 'osrm',
            shape_format: 'geojson'
    };

    // Convert the request into a URL parameter
    const url =
        'https://valhalla1.openstreetmap.de/route?json=' +
        encodeURIComponent(JSON.stringify(request));

    try {

       // Identify the application when requesting routing data
        const response = await fetch(url, {
            headers: {
                'X-Client-Id': 'caspergrace.github.io/toronto-library-explorer'
    }
});

        if (!response.ok) {
            throw new Error('Could not calculate route');
        }

        const data = await response.json();

        // Ignore outdated requests
        if (requestId !== routeRequestId) {
            return;
        }

        // Remove the previous route
        if (routeLayer) {
            map.removeLayer(routeLayer);
        }

        // Remove the original straight-line connection
        if (nearestLine) {
            map.removeLayer(nearestLine);
            nearestLine = null;
        }

        // Extract the GeoJSON route geometry
        const routeGeometry = data.routes[0].geometry;

        // Display the route with mode-specific styling
        routeLayer = L.geoJSON(routeGeometry, {
            style: {
                color: mode === 'pedestrian'
                    ? '#8055a5'
                    : '#245c46',
                weight: 4,
                opacity: 0.9,
                dashArray: mode === 'pedestrian'
                    ? '8, 6'
                    : null
            },
            interactive: false
        }).addTo(map);

       // Convert route distance from metres to kilometres
        const distance = (data.routes[0].distance / 1000).toFixed(2);

        // Convert route duration from seconds to minutes
        const minutes = Math.round(data.routes[0].duration / 60);

        const modeName = mode === 'pedestrian'
            ? 'Walking'
            : 'Cycling';

        // Display the route statistics
        result.textContent =
            `${modeName} route: ${distance} km | Approx. ${minutes} min`;

        // Zoom to display the full route
        map.fitBounds(routeLayer.getBounds(), {
            padding: [50, 50]
        });

    } catch (error) {

        if (requestId !== routeRequestId) {
            return;
        }

        result.textContent = 'Unable to calculate route.';
        console.error('Routing error:', error);
    }
}

// STEP 24: Calculate a route based on the selected transportation mode
    document.getElementById('walkingRoute')
        .addEventListener('click', function() {
            calculateRoute('pedestrian');
        });

    document.getElementById('cyclingRoute')
        .addEventListener('click', function() {
            calculateRoute('bicycle');
        });