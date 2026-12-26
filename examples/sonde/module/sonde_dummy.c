// SPDX-License-Identifier: GPL-2.0
/* A device made of nothing, and its driver: to bind and unbind without risk. It touches no hardware. */

#include <linux/err.h>
#include <linux/mod_devicetable.h>
#include <linux/module.h>
#include <linux/platform_device.h>

static struct platform_device *dummy;

static int sonde_dummy_probe(struct platform_device *pdev)
{
	dev_info(&pdev->dev, "bound\n");
	return 0;
}

static const struct platform_device_id sonde_dummy_ids[] = {
	{ .name = "sonde-dummy" },
	{ }
};
MODULE_DEVICE_TABLE(platform, sonde_dummy_ids);

static struct platform_driver sonde_dummy_driver = {
	.probe = sonde_dummy_probe,
	.id_table = sonde_dummy_ids,
	.driver = { .name = "sonde-dummy" },
};

static int __init sonde_dummy_init(void)
{
	int err = platform_driver_register(&sonde_dummy_driver);

	if (err)
		return err;
	dummy = platform_device_register_simple("sonde-dummy", PLATFORM_DEVID_NONE, NULL, 0);
	if (IS_ERR(dummy)) {
		platform_driver_unregister(&sonde_dummy_driver);
		return PTR_ERR(dummy);
	}
	return 0;
}
module_init(sonde_dummy_init);

static void __exit sonde_dummy_exit(void)
{
	platform_device_unregister(dummy);
	platform_driver_unregister(&sonde_dummy_driver);
}
module_exit(sonde_dummy_exit);

MODULE_DESCRIPTION("A device made of nothing, for Sonde");
MODULE_LICENSE("GPL");
