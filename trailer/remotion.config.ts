/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(0.55);
Config.setJpegQuality(97);
Config.setColorSpace("bt709");
Config.setCrf(15);
Config.setX264Preset("slow");
Config.setAudioBitrate("320k");
Config.setSampleRate(48000);
Config.setConcurrency(6);
