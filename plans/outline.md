# WoodForTrees.org refresh

## Background

WoodForTrees.org is a climate data analysis site I created in 2008 to
investigate claims around global warming.  It was created in PHP, using
an underlying C++ command line tool which does the analysis.  A background
cron job fetches public datasets and conforms them into a standard format
similar to GnuPlot input.  It uses GnuPlot to create the actual graphs.

See the site at woodfortrees.org, and the front and back-end code in
../world.wft (git on cargo:/home/git/woodfortrees.git)

It is still widely used (not always correctly) but is looking very old
now, and many of the dataset feeds are out of date.  Because all the processing
is done server-side, it is quite expensive on CPU.

## The refresh

I want to update it to an entirely client-side app, with a similar
stack to SynFlo (sandtreader/synflo).  I want the UI to model the data
flow in a very similar way to SynFlo, with datasets on the 'wires'
rather than audio or MIDI.  Each processing step is a module with
parameters.

We could still do the data fetching and reformatting on the server - potentially
reusing some existing code, although Python is probably better at this kind of
thing.  Alternatively we could have the client fetch the original sources and
process and cache the result locally.  For discussion.

## Look and feel

Dark on white (lightly gridded) background, pallettes and inspectors
like Delinya (sandtreader/delinya).

## URLs

The existing site allows copy of image URLs (/graph) to regenerate the
image, which has been widely used (and abused) - part of the reason
for the high CPU usage, where images have been transcluded in
high-traffic sites.  We should ban this - indeed, client-side
generation effectively prevents this anyway.

What we do want to retain is the ability to create a URL which recreates a
certain graph state in the site itself.  Support of the legacy URL format
(/plot/...) would be nice.

## Datasets

A dataset has a name, a source URL, a reference URL, a time span and time
unit.  The old system always uses months, but it would be good to allow
any time unit here.  As the data is modified through the graph chain it
should remember the list of processing steps so the graph can show the
legend.

## Multi-dataset

One problem with the existing site is if you want to do the same
processing on multiple datasets on the same graph - which is quite
common - you have to replicate all the steps on each dataset.  It
would be good if graph edges carried multiple datasets, and inputs
would accept multiple connections, which combine them; later
processing steps would then apply to all of them.  The final graph
node will plot as many curves as it receives.
